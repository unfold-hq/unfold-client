const MACH_O_64 = 0xfeedfacf
const MANY_ARCHITECTURES = 0xcafebabe
const HEADER_SIZE = 32
const SEGMENT_64 = 0x19
const CODE_SIGNATURE = 0x1d
const ARCHITECTURE_SIZE = 20

function* loadCommands(binary) {
  const count = binary.readUInt32LE(16)
  let at = HEADER_SIZE
  for (let index = 0; index < count; index += 1) {
    const size = binary.readUInt32LE(at + 4)
    yield { kind: binary.readUInt32LE(at), at, size }
    at += size
  }
}

const isLinkEdit = (binary, { kind, at }) =>
  kind === SEGMENT_64 && binary.toString('latin1', at + 8, at + 18) === '__LINKEDIT'

function withoutSignatureOfOneArchitecture(binary) {
  const commands = [...loadCommands(binary)]
  const signature = commands.find(({ kind }) => kind === CODE_SIGNATURE)
  if (!signature) {
    return binary
  }
  const signatureStart = binary.readUInt32LE(signature.at + 8)
  const linkEdit = commands.find((command) => isLinkEdit(binary, command))
  const linkEditStart = Number(binary.readBigUInt64LE(linkEdit.at + 40))
  const commandsEnd = HEADER_SIZE + binary.readUInt32LE(20)
  const stripped = Buffer.from(binary.subarray(0, signatureStart))
  stripped.writeBigUInt64LE(BigInt(signatureStart - linkEditStart), linkEdit.at + 48)
  stripped.copyWithin(signature.at, signature.at + signature.size, commandsEnd)
  stripped.fill(0, commandsEnd - signature.size, commandsEnd)
  stripped.writeUInt32LE(commands.length - 1, 16)
  stripped.writeUInt32LE(commandsEnd - HEADER_SIZE - signature.size, 20)
  return stripped
}

const roundUp = (offset, power) => Math.ceil(offset / 2 ** power) * 2 ** power

function withoutSignatureOfEachArchitecture(binary) {
  const count = binary.readUInt32BE(4)
  const header = Buffer.from(binary.subarray(0, 8 + count * ARCHITECTURE_SIZE))
  const parts = [header]
  let end = header.length
  for (let index = 0; index < count; index += 1) {
    const at = 8 + index * ARCHITECTURE_SIZE
    const [offset, size, alignment] = [8, 12, 16].map((field) => binary.readUInt32BE(at + field))
    const slice = withoutSignatureOfOneArchitecture(binary.subarray(offset, offset + size))
    const start = roundUp(end, alignment)
    parts.push(Buffer.alloc(start - end), slice)
    header.writeUInt32BE(start, at + 8)
    header.writeUInt32BE(slice.length, at + 12)
    end = start + slice.length
  }
  return Buffer.concat(parts)
}

export function withoutSignature(binary) {
  if (binary.readUInt32BE(0) === MANY_ARCHITECTURES) {
    return withoutSignatureOfEachArchitecture(binary)
  }
  if (binary.readUInt32LE(0) !== MACH_O_64) {
    throw new Error('Not a 64-bit Mach-O file')
  }
  return withoutSignatureOfOneArchitecture(binary)
}
