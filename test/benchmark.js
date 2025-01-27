import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'
import { parse, format } from '../src/index.js'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const benchmarksPath = path.join(__dirname, 'kdl-official', 'tests', 'benchmarks')
const benchmarks = fs.readdirSync(benchmarksPath)

for (const benchmark of benchmarks) {
  const filePath = path.join(benchmarksPath, benchmark)
  const file = fs.readFileSync(filePath, 'utf8')

  console.time(benchmark)
  const { output, errors } = parse(file)
  assert.deepStrictEqual(errors, [])
  format(output)
  console.timeEnd(benchmark)
}
