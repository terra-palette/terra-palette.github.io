'use strict'
// The five swatches form a folded paper bird when no artwork is available.
// SVGs are self-contained so that they can also be drawn onto a postcard.
const emblem = (() => {
  const cache = new WeakMap()
  return function emblem(version) {
    if (cache.has(version)) return cache.get(version)
    const c = version.p.map(s => s.hex)
    const seed = [...version.key].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 0)
    const tilt = seed % 29 - 14
    const wing = 45 + (seed % 5) * 36
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="660" height="600" viewBox="0 0 660 600">
      <g fill="none" stroke="${c[4]}" opacity=".52">
        <circle cx="330" cy="300" r="238" stroke-dasharray="3 8" stroke-width="3"/>
        <circle cx="330" cy="300" r="211"/>
        <path d="M50 300h560M330 21v558" stroke-dasharray="28 12 4 12"/>
      </g>
      <circle cx="330" cy="300" r="184" fill="${c[2]}" opacity=".22"/>
      <circle cx="${398+tilt*3}" cy="174" r="64" fill="${c[4]}"/>
      <g transform="rotate(${tilt} 330 300)" stroke="#fff" stroke-opacity=".2" stroke-linejoin="round">
        <path fill="${c[1]}" d="M328 347 ${wing} 74 222 369Z"/>
        <path fill="${c[3]}" d="M324 304 500 28 419 284Z"/>
        <path fill="${c[0]}" d="M259 357 50 414 337 383 380 308Z"/>
        <path fill="${c[4]}" d="M72 186 350 278 392 377 278 336Z"/>
        <path fill="${c[2]}" d="M72 186 278 336 331 415Z"/>
        <path fill="${c[3]}" d="M278 336 368 321 331 415Z"/>
        <path fill="${c[1]}" d="M331 415 368 321 504 231 435 343Z"/>
        <path fill="${c[4]}" d="M504 231 577 293 476 276Z"/>
        <path fill="${c[0]}" d="M278 336 331 415 ${119+tilt} 534Z"/>
        <path fill="${c[3]}" d="M278 336 ${119+tilt} 534 230 366Z"/>
      </g>
    </svg>`
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    cache.set(version, url)
    return url
  }
})()
