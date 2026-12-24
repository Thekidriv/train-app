import { describe, it, expect, afterEach, vi } from 'vitest'
import { extractFirstUrl, parseSharedParams, stripSharedParams, consumeSharedPayload } from './shareTarget'

const q = (obj) => '?' + new URLSearchParams(obj).toString()

describe('extractFirstUrl', () => {
  it('finds the first link in text', () => {
    expect(extractFirstUrl('Look https://www.instagram.com/reel/Abc123/?igsh=xyz and http://b.co')).toBe(
      'https://www.instagram.com/reel/Abc123/?igsh=xyz',
    )
  })
  it('drops trailing punctuation and unbalanced brackets', () => {
    expect(extractFirstUrl('Try this: https://youtu.be/abc.')).toBe('https://youtu.be/abc')
    expect(extractFirstUrl('(see https://example.com/a)')).toBe('https://example.com/a')
    expect(extractFirstUrl('https://en.wikipedia.org/wiki/Ragu_(sauce)')).toBe(
      'https://en.wikipedia.org/wiki/Ragu_(sauce)',
    )
  })
  it('returns empty when there is no link', () => {
    expect(extractFirstUrl('just words')).toBe('')
    expect(extractFirstUrl(null)).toBe('')
    expect(extractFirstUrl('ftp://nope.example')).toBe('')
  })
})

describe('parseSharedParams', () => {
  it('returns null without share params', () => {
    expect(parseSharedParams('')).toBeNull()
    expect(parseSharedParams('?tab=inbox&url=https://x.example')).toBeNull()
  })

  it('uses url when present', () => {
    expect(
      parseSharedParams(q({ share_title: 'Crispy rice', share_text: 'so good', share_url: 'https://tiktok.com/@a/video/1' })),
    ).toEqual({ url: 'https://tiktok.com/@a/video/1', title: 'Crispy rice', note: 'so good' })
  })

  it('pulls the link out of text when url is empty (Instagram)', () => {
    expect(
      parseSharedParams(q({ share_title: '', share_text: 'Watch this reel https://www.instagram.com/reel/Abc/?igsh=1', share_url: '' })),
    ).toEqual({ url: 'https://www.instagram.com/reel/Abc/?igsh=1', title: '', note: 'Watch this reel' })
  })

  it('leaves no note when text is only the link', () => {
    expect(parseSharedParams(q({ share_text: 'https://youtu.be/abc' }))).toEqual({
      url: 'https://youtu.be/abc',
      title: '',
      note: '',
    })
    expect(parseSharedParams(q({ share_text: 'https://youtu.be/abc', share_url: 'https://youtu.be/abc' }))).toEqual({
      url: 'https://youtu.be/abc',
      title: '',
      note: '',
    })
  })

  it('drops a title that only repeats the link', () => {
    expect(parseSharedParams(q({ share_title: 'https://a.example/x', share_url: 'https://a.example/x' }))).toEqual({
      url: 'https://a.example/x',
      title: '',
      note: '',
    })
  })

  it('keeps text-only shares and ignores empty ones', () => {
    expect(parseSharedParams(q({ share_title: 'Idea', share_text: 'miso butter pasta' }))).toEqual({
      url: '',
      title: 'Idea',
      note: 'miso butter pasta',
    })
    expect(parseSharedParams(q({ share_title: '', share_text: ' ', share_url: '' }))).toBeNull()
  })

  it('does not accept a non-http url', () => {
    expect(parseSharedParams(q({ share_url: 'javascript:alert(1)', share_title: 'x' }))).toEqual({
      url: '',
      title: 'x',
      note: '',
    })
  })
})

describe('stripSharedParams', () => {
  it('removes only the share params', () => {
    expect(stripSharedParams('?share_title=a&share_text=b&share_url=c')).toBe('')
    expect(stripSharedParams('?foo=1&share_text=b')).toBe('?foo=1')
    expect(stripSharedParams('')).toBe('')
  })
})

describe('consumeSharedPayload', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns null outside a browser', () => {
    expect(consumeSharedPayload()).toBeNull()
  })

  it('returns the payload once and cleans the address bar', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', {
      location: { search: q({ share_text: 'yum https://instagram.com/reel/Z/', keep: '1' }), pathname: '/train-app/', hash: '#x' },
      history: { state: null, replaceState },
    })
    expect(consumeSharedPayload()).toEqual({ url: 'https://instagram.com/reel/Z/', title: '', note: 'yum' })
    expect(replaceState).toHaveBeenCalledWith(null, '', '/train-app/?keep=1#x')
  })

  it('leaves ordinary URLs untouched', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', {
      location: { search: '?keep=1', pathname: '/', hash: '' },
      history: { state: null, replaceState },
    })
    expect(consumeSharedPayload()).toBeNull()
    expect(replaceState).not.toHaveBeenCalled()
  })
})
