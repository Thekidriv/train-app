// Pure helpers for retail barcodes (EAN-13, EAN-8, UPC-A, UPC-E, GTIN-14).
// No DOM, no camera. Safe to import anywhere, including the food lookup code.

// Strip the spaces and dashes people type or paste. Anything else is left in
// place so callers can reject it.
export function cleanInput(raw) {
  return String(raw ?? '').replace(/[\s\-]/g, '')
}

export function isDigits(s) {
  return typeof s === 'string' && /^\d+$/.test(s)
}

// GS1 check digit for a body WITHOUT its check digit (7, 11, 12 or 13 digits).
// Weights run 3,1,3,1... starting from the rightmost body digit.
export function gtinCheckDigit(body) {
  if (!isDigits(body)) return null
  let sum = 0
  for (let i = 0; i < body.length; i++) {
    const digit = body.charCodeAt(body.length - 1 - i) - 48
    sum += digit * (i % 2 === 0 ? 3 : 1)
  }
  return (10 - (sum % 10)) % 10
}

// True when `code` is 8, 12, 13 or 14 digits and its last digit is the right
// check digit. An 8-digit UPC-E is NOT valid here, expand it first.
export function isValidGtin(code) {
  if (!isDigits(code)) return false
  if (![8, 12, 13, 14].includes(code.length)) return false
  return gtinCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1])
}

// Expand UPC-E to the 12-digit UPC-A it stands for.
// Accepts 8 digits (number system + 6 + check), 7 digits (number system + 6)
// or the bare 6 digits (number system 0 assumed). With 8 digits the check
// digit is verified. Returns the UPC-A string, or null when it is not UPC-E.
export function expandUpcE(code) {
  if (!isDigits(code)) return null
  let system = '0'
  let six
  let check = null
  if (code.length === 6) {
    six = code
  } else if (code.length === 7) {
    system = code[0]
    six = code.slice(1)
  } else if (code.length === 8) {
    system = code[0]
    six = code.slice(1, 7)
    check = Number(code[7])
  } else {
    return null
  }
  if (system !== '0' && system !== '1') return null

  const [d1, d2, d3, d4, d5, d6] = six
  let body
  if (d6 === '0' || d6 === '1' || d6 === '2') {
    body = `${system}${d1}${d2}${d6}0000${d3}${d4}${d5}`
  } else if (d6 === '3') {
    body = `${system}${d1}${d2}${d3}00000${d4}${d5}`
  } else if (d6 === '4') {
    body = `${system}${d1}${d2}${d3}${d4}00000${d5}`
  } else {
    body = `${system}${d1}${d2}${d3}${d4}${d5}0000${d6}`
  }
  const expected = gtinCheckDigit(body)
  if (check !== null && check !== expected) return null
  return body + expected
}

// 12-digit UPC-A -> 13-digit EAN-13 (leading zero). 13 digits pass through.
export function toEan13(code) {
  if (!isDigits(code)) return null
  if (code.length === 12) return '0' + code
  if (code.length === 13) return code
  return null
}

// 13-digit EAN-13 that starts with 0 -> the 12-digit UPC-A. 12 digits pass
// through. Returns null when the code has no UPC-A form.
export function toUpcA(code) {
  if (!isDigits(code)) return null
  if (code.length === 12) return code
  if (code.length === 13 && code[0] === '0') return code.slice(1)
  return null
}

// Every spelling of the same product code, canonical one first. Useful when a
// food database stores UPC-A as 12 digits and another as 13.
export function barcodeVariants(code) {
  const out = []
  const add = (c) => {
    if (c && !out.includes(c)) out.push(c)
  }
  add(code)
  add(toEan13(code))
  add(toUpcA(code))
  return out
}

// True when two codes name the same product, however each was spelled:
// UPC-A (12 digits), its EAN-13 form (leading 0) and a 0-padded GTIN-14 all
// match. Empty or non-numeric values never match.
export function sameBarcode(a, b) {
  const key = (c) => cleanInput(c).replace(/^0+/, '')
  const ka = key(a)
  const kb = key(b)
  return !!ka && isDigits(ka) && ka === kb
}

const FORMAT_ALIASES = {
  ean13: 'ean_13',
  ean8: 'ean_8',
  upca: 'upc_a',
  upce: 'upc_e',
  code128: 'code_128',
}

function normalizeFormat(format) {
  if (!format) return ''
  const f = String(format).toLowerCase().replace(/-/g, '_')
  return FORMAT_ALIASES[f.replace(/_/g, '')] || f
}

const fail = (error) => ({ ok: false, code: '', format: '', error })

// Turn whatever a decoder or a person produced into one canonical code.
//
//   UPC-A (12)        -> 13 digits with a leading 0
//   UPC-E (8)         -> expanded to UPC-A, then 13 digits
//   EAN-13 (13)       -> unchanged
//   EAN-8 (8)         -> unchanged (8 digits)
//   GTIN-14 (14)      -> 13 digits when it starts with 0, else unchanged
//
// `format` is an optional hint ('ean_13', 'ean_8', 'upc_a', 'upc_e',
// 'code_128'). It only matters for 8-digit codes, where EAN-8 and UPC-E look
// alike. Without a hint, an 8-digit code is read as EAN-8 if that check digit
// is right, otherwise as UPC-E.
//
// Returns { ok: true, code, format } or { ok: false, error }.
export function normalizeBarcode(raw, format) {
  const s = cleanInput(raw)
  const hint = normalizeFormat(format)
  if (!s) return fail('Enter the numbers under the barcode.')
  if (!isDigits(s)) return fail('Barcodes are numbers only.')
  if (/^0+$/.test(s)) return fail('That is not a product barcode.')

  if (s.length === 8) {
    const asUpcE = () => {
      const upcA = expandUpcE(s)
      return upcA && !/^0+$/.test(upcA)
        ? { ok: true, code: '0' + upcA, format: 'upc_e' }
        : null
    }
    const asEan8 = () => (isValidGtin(s) ? { ok: true, code: s, format: 'ean_8' } : null)
    let result
    if (hint === 'upc_e') result = asUpcE()
    else if (hint === 'ean_8') result = asEan8()
    else result = asEan8() || asUpcE()
    return result || fail('That number does not check out. Look for a typo.')
  }

  if (s.length === 12 || s.length === 13 || s.length === 14) {
    if (!isValidGtin(s)) return fail('That number does not check out. Look for a typo.')
    if (s.length === 12) return { ok: true, code: '0' + s, format: 'upc_a' }
    if (s.length === 13) return { ok: true, code: s, format: 'ean_13' }
    if (s[0] === '0') return normalizeBarcode(s.slice(1), 'ean_13')
    return { ok: true, code: s, format: 'gtin_14' }
  }

  return fail('Barcodes are 8, 12 or 13 digits long.')
}
