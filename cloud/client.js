import { createAuthClient } from '@neon/auth'

const auth=createAuthClient(AUTH_ENDPOINT)

function failure(status,message){return Object.assign(Error(message),{status})}
async function call(request){
  const {data,error}=await request.catch(e=>({error:e.error||e}))
  if(!error)return data
  const {status,code=''}=error
  if(status===429||/RATE_LIMIT|TOO_MANY/.test(code))throw failure(429,'操作过于频繁，请稍后再试。')
  if(/EMAIL_NOT_VERIFIED/.test(code))throw failure(403,'邮箱还未验证，请使用验证码。')
  if(/OTP|CODE_EXPIRED/.test(code))throw failure(400,'验证码错误或已失效，请检查最新邮件或重新发送。')
  if(status===401)throw failure(401,'邮箱或密码错误，或会话已失效。')
  if(!status||status>=500)throw failure(503,'认证服务暂时不可用，请检查网络后重试。')
  throw failure(status,'操作未完成，请检查邮箱、密码和验证码。')
}

async function session(signal){
  const data=await call(auth.getSession({fetchOptions:{signal,headers:{'X-Force-Fetch':'true'}}}))
  return data?.user?.emailVerified?data.user:null
}

export async function api(path,body,signal){
  const {email,password,otp}=body
  const options={fetchOptions:{signal}}
  switch(path){
    case 'register':return call(auth.signUp.email({email,password,name:'Terra Palette',...options}))
    case 'login':return call(auth.signIn.email({email,password,...options}))
    case 'verify':return call(auth.emailOtp.verifyEmail({email,otp,...options}))
    case 'resend':return call(auth.emailOtp.sendVerificationOtp({email,type:'email-verification',...options}))
    case 'forgot':
      try{return await call(auth.emailOtp.requestPasswordReset({email,...options}))}
      catch(e){
        if(e.status!==404)throw e
        return call(auth.forgetPassword.emailOtp({email,...options}))
      }
    case 'reset':
      await call(auth.emailOtp.checkVerificationOtp({email,otp,type:'forget-password',...options}))
      return call(auth.emailOtp.resetPassword({email,password,otp,...options}))
    case 'logout':return call(auth.signOut(options))
  }
  const user=await session(signal)
  if(!user)return {uid:null}
  const jwt=await call(auth.token(options))
  if(!jwt?.token)throw failure(401,'会话不可用，请重新登录。')
  const response=await fetch('/tp/'+path,{method:'POST',credentials:'omit',cache:'no-store',
    redirect:'error',signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt.token},
    body:JSON.stringify(body)})
  if(!response.ok)throw failure(response.status,response.status===413?'存档容量不足，请导出备份。':
    response.status===429?'请求太频繁，请稍后重试。':'云端读写失败，请稍后重试。')
  const result=await response.json()
  // Never store email addresses in books, cache keys or progress responses.
  return {...result,name:user.email.replace(/^(.).+?@/,'$1***@')}
}
