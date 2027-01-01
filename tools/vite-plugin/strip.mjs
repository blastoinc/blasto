// Keep every instruction, import and application section byte for byte.
// Read section lengths only after the JS engine has validated the module.
export function stripSymbols(bytes) {
  const original = new WebAssembly.Module(bytes)
  const parts = [bytes.subarray(0, 8)]
  let offset = 8
  function length() {
    let size = 0
    for (let shift = 0; shift <= 28; shift += 7) {
      const byte = bytes[offset++]
      size += (byte & 127) * 2 ** shift
      if (byte < 128) return size
    }
    throw new Error('Invalid WebAssembly length')
  }
  while (offset < bytes.length) {
    const start = offset
    const section = bytes[offset++]
    const size = length()
    const end = offset + size
    let keep = true
    if (section === 0) {
      const count = length()
      const name = bytes.toString('utf8', offset, offset + count)
      keep = name !== 'name' && name !== 'producers'
    }
    if (keep) parts.push(bytes.subarray(start, end))
    offset = end
  }
  const stripped = Buffer.concat(parts)
  const before = WebAssembly.Module.customSections(original, 'blasto.browser.v1')
  const after = WebAssembly.Module.customSections(new WebAssembly.Module(stripped), 'blasto.browser.v1')
  if (before.length !== 1 || after.length !== 1 || !Buffer.from(before[0]).equals(Buffer.from(after[0]))) {
    throw new Error('Expected one unchanged Blasto browser signature')
  }
  return stripped
}
