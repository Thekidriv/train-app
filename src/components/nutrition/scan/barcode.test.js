import { describe, it, expect } from 'vitest'
import {
  cleanInput,
  gtinCheckDigit,
  isValidGtin,
  expandUpcE,
  toEan13,
  toUpcA,
  barcodeVariants,
  normalizeBarcode,
  sameBarcode,
} from './barcode'

describe('gtinCheckDigit', () => {
  it('computes EAN-13, UPC-A and EAN-8 check digits', () => {
    expect(gtinCheckDigit('400638133393')).toBe(1)
    expect(gtinCheckDigit('590123412345')).toBe(7)
    expect(gtinCheckDigit('03600029145')).toBe(2)
    expect(gtinCheckDigit('7351353')).toBe(7)
    expect(gtinCheckDigit('9638507')).toBe(4)
  })
  it('returns 0, not 10, when the sum is a multiple of ten', () => {
    expect(gtinCheckDigit('0000000')).toBe(0)
    expect(gtinCheckDigit('04210000526'.slice(0, 10) + '0')).not.toBe(10)
  })
  it('rejects non-digits', () => {
    expect(gtinCheckDigit('12a')).toBeNull()
    expect(gtinCheckDigit('')).toBeNull()
  })
})

describe('isValidGtin', () => {
  it('accepts valid codes of each length', () => {
    expect(isValidGtin('4006381333931')).toBe(true)
    expect(isValidGtin('036000291452')).toBe(true)
    expect(isValidGtin('73513537')).toBe(true)
    expect(isValidGtin('10012345678902')).toBe(true)
  })
  it('rejects a single wrong digit', () => {
    expect(isValidGtin('4006381333932')).toBe(false)
    expect(isValidGtin('4006381333831')).toBe(false)
    expect(isValidGtin('036000291453')).toBe(false)
    expect(isValidGtin('73513538')).toBe(false)
  })
  it('rejects wrong lengths and junk', () => {
    expect(isValidGtin('12345')).toBe(false)
    expect(isValidGtin('40063813339310')).toBe(false)
    expect(isValidGtin('40063813339ab')).toBe(false)
    expect(isValidGtin(4006381333931)).toBe(false)
    expect(isValidGtin('')).toBe(false)
  })
})

describe('expandUpcE', () => {
  it('expands each of the last-digit rules', () => {
    // rule 0-2: manufacturer ends in the last digit + 00
    expect(expandUpcE('04252614')).toBe('042100005264')
    expect(expandUpcE('0123450')).toBe('01200000345' + gtinCheckDigit('01200000345'))
    expect(expandUpcE('0123452')).toBe('01220000345' + gtinCheckDigit('01220000345'))
    // rule 3
    expect(expandUpcE('0123453')).toBe('01230000045' + gtinCheckDigit('01230000045'))
    // rule 4
    expect(expandUpcE('0123454')).toBe('01234000005' + gtinCheckDigit('01234000005'))
    // rule 5-9
    expect(expandUpcE('01234565')).toBe('012345000065')
    expect(expandUpcE('0123459')).toBe('01234500009' + gtinCheckDigit('01234500009'))
  })
  it('accepts the bare 6 digits and assumes number system 0', () => {
    expect(expandUpcE('425261')).toBe('042100005264')
  })
  it('always returns a valid UPC-A', () => {
    for (const c of ['04252614', '01234565', '0123450', '1123453', '654321']) {
      expect(isValidGtin(expandUpcE(c))).toBe(true)
    }
  })
  it('rejects a wrong check digit, a bad number system and bad lengths', () => {
    expect(expandUpcE('04252615')).toBeNull()
    expect(expandUpcE('24252614')).toBeNull()
    expect(expandUpcE('12345')).toBeNull()
    expect(expandUpcE('123456789')).toBeNull()
    expect(expandUpcE('04a52614')).toBeNull()
  })
})

describe('toEan13 / toUpcA / barcodeVariants', () => {
  it('pads UPC-A and leaves EAN-13 alone', () => {
    expect(toEan13('036000291452')).toBe('0036000291452')
    expect(toEan13('4006381333931')).toBe('4006381333931')
    expect(toEan13('73513537')).toBeNull()
  })
  it('strips the leading zero only when there is one', () => {
    expect(toUpcA('0036000291452')).toBe('036000291452')
    expect(toUpcA('036000291452')).toBe('036000291452')
    expect(toUpcA('4006381333931')).toBeNull()
  })
  it('lists every spelling, canonical first', () => {
    expect(barcodeVariants('0036000291452')).toEqual(['0036000291452', '036000291452'])
    expect(barcodeVariants('4006381333931')).toEqual(['4006381333931'])
    expect(barcodeVariants('73513537')).toEqual(['73513537'])
  })
})

describe('normalizeBarcode', () => {
  it('gives UPC-A and the same code read as EAN-13 one canonical form', () => {
    const a = normalizeBarcode('036000291452', 'upc_a')
    const b = normalizeBarcode('0036000291452', 'ean_13')
    expect(a).toEqual({ ok: true, code: '0036000291452', format: 'upc_a' })
    expect(b.code).toBe(a.code)
  })
  it('keeps EAN-13 and EAN-8 as they are', () => {
    expect(normalizeBarcode('4006381333931').code).toBe('4006381333931')
    expect(normalizeBarcode('73513537', 'ean_8')).toEqual({
      ok: true,
      code: '73513537',
      format: 'ean_8',
    })
  })
  it('expands UPC-E to 13 digits', () => {
    expect(normalizeBarcode('04252614', 'upc_e')).toEqual({
      ok: true,
      code: '0042100005264',
      format: 'upc_e',
    })
  })
  it('works out an 8-digit code with no hint', () => {
    expect(normalizeBarcode('73513537').format).toBe('ean_8')
    expect(normalizeBarcode('04252614').code).toBe('0042100005264')
  })
  it('respects the format hint for 8-digit codes', () => {
    expect(normalizeBarcode('73513537', 'upc_e').ok).toBe(false)
    expect(normalizeBarcode('04252614', 'ean_8').ok).toBe(false)
  })
  it('understands the format names both decoders use', () => {
    expect(normalizeBarcode('04252614', 'UPC_E').ok).toBe(true)
    expect(normalizeBarcode('04252614', 'upc-e').ok).toBe(true)
    expect(normalizeBarcode('73513537', 'EAN_8').ok).toBe(true)
  })
  it('trims a GTIN-14 with a leading zero and keeps a real one', () => {
    expect(normalizeBarcode('04006381333931').code).toBe('4006381333931')
    expect(normalizeBarcode('00036000291452').code).toBe('0036000291452')
    expect(normalizeBarcode('10012345678902')).toEqual({
      ok: true,
      code: '10012345678902',
      format: 'gtin_14',
    })
  })
  it('cleans up typed input', () => {
    expect(cleanInput(' 0 36000-29145 2 ')).toBe('036000291452')
    expect(normalizeBarcode(' 0 36000-29145 2 ').code).toBe('0036000291452')
  })
  it('rejects misreads and junk with a reason', () => {
    for (const bad of [
      '',
      '   ',
      '4006381333932',
      '036000291453',
      '73513538',
      '1234567',
      '123456789',
      'ABC-123',
      '0000000000000',
      '00000000',
      null,
      undefined,
    ]) {
      const r = normalizeBarcode(bad)
      expect(r.ok).toBe(false)
      expect(r.code).toBe('')
      expect(typeof r.error).toBe('string')
      expect(r.error.length).toBeGreaterThan(0)
    }
  })
  it('only ever returns digits', () => {
    for (const good of ['036000291452', '4006381333931', '73513537', '04252614']) {
      expect(normalizeBarcode(good).code).toMatch(/^\d+$/)
    }
  })
})

describe('sameBarcode', () => {
  it('matches UPC-A against its EAN-13 and GTIN-14 spellings', () => {
    expect(sameBarcode('012345678905', '0012345678905')).toBe(true)
    expect(sameBarcode('0012345678905', '012345678905')).toBe(true)
    expect(sameBarcode('00012345678905', '012345678905')).toBe(true)
    expect(sameBarcode('0 12345-678905', '012345678905')).toBe(true)
  })

  it('does not match different, empty or non-numeric codes', () => {
    expect(sameBarcode('012345678905', '012345678912')).toBe(false)
    expect(sameBarcode('', '')).toBe(false)
    expect(sameBarcode(null, undefined)).toBe(false)
    expect(sameBarcode('abc', 'abc')).toBe(false)
    expect(sameBarcode('0000', '0')).toBe(false)
  })
})
