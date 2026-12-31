/* eslint-env mocha */

import assert from 'node:assert'
import path from 'node:path'
import url from 'node:url'
import fs from 'node:fs'
import { parse, format, query } from '../src/index.js'

function prepareExpectations (nodes) {
  return nodes.map(node => ({
    name: node.name ?? 'node',
    values: node.values ?? [],
    properties: node.properties ?? {},
    children: node.children ? prepareExpectations(node.children) : [],
    tags: {
      name: node.tags?.name,
      values: node.tags?.values ?? Array(node.values ? node.values.length : 0).fill(undefined),
      properties: node.tags?.properties ?? {}
    }
  }))
}

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const suite = JSON.parse(fs.readFileSync(path.join(__dirname, 'suite.json'), 'utf8'))
const customTests = path.join(__dirname, './kdl')
const customTestFile = fs.readdirSync(customTests)

describe('Custom tests', function () {
  for (const test of customTestFile) {
    const name = test.slice(0, -4)
    const input = fs.readFileSync(path.join(customTests, test), 'utf8')

    describe(name, function () {
      if (name in suite) {
        it('parses', function () {
          const actual = parse(input)

          if (actual.errors.length) {
            throw actual.errors[0]
          }

          const expected = prepareExpectations(suite[name])
          assert.deepStrictEqual(actual.output, expected)
        })
      } else {
        it('fails to parse', function () {
          const { errors } = parse(input)
          assert.notDeepStrictEqual(errors, [])
        })
      }
    })
  }
})

describe('Format options', function () {
  describe('printNullArgs', function () {
    const { output } = parse('node (a)1 (b)#null (c)2 #null 3')

    it('prints null values by default', function () {
      assert.strictEqual(format(output), 'node (a)1 (b)#null (c)2 #null 3\n')
    })

    it('keeps the tags of other values when leaving out null values', function () {
      assert.strictEqual(format(output, { printNullArgs: false }), 'node (a)1 (c)2 3\n')
    })
  })
})

describe('Query', function () {
  describe('comparison with falsy values', function () {
    const { output } = parse(`
      number 0 prop=0
      number 1 prop=1
      boolean #false prop=#false
      boolean #true prop=#true
      string "" prop=""
      string "a" prop="a"
      nothing #null prop=#null
      "" 2
    `)

    const tests = {
      'number[val() = 0]': [0],
      'number[val() != 0]': [1],
      'number[val() > 0]': [1],
      'number[val() >= 0]': [0, 1],
      'number[val() < 0]': [],
      'number[val() <= 0]': [0],
      'number[prop(prop) = 0]': [0],
      'boolean[val() = #false]': [false],
      'boolean[prop(prop) != #false]': [true],
      'string[val() = ""]': [''],
      'string[prop(prop) != ""]': ['a'],
      'string[val() ^= ""]': ['', 'a'],
      'string[val() $= ""]': ['', 'a'],
      'string[val() *= ""]': ['', 'a'],
      'nothing[val() = #null]': [null],
      'nothing[prop(prop) != #null]': [],
      '[name() = ""]': [2]
    }

    for (const [input, expected] of Object.entries(tests)) {
      it(input, function () {
        assert.deepStrictEqual(query(output, `${input} => val()`), expected)
      })
    }
  })
})

const KDL4J_BROKEN_OUTPUT_TESTS = new Set([
  // Different float formats
  'hex.kdl',
  'hex_int.kdl',
  'negative_exponent.kdl',
  'negative_float.kdl',
  'no_decimal_exponent.kdl',
  'numeric_prop.kdl',
  'positive_exponent.kdl',
  'prop_float_type.kdl',
  'slashdash_negative_number.kdl',
  'underscore_in_exponent.kdl',
  'underscore_in_float.kdl',
  'zero_float.kdl',

  // Different float+integer formats
  'parse_all_arg_types.kdl',

  // Limitations of JavaScript numbers
  'sci_notation_large.kdl',
  'sci_notation_small.kdl'
])

const KDL4J_OPTIONS = {
  escapes: {},
  requireSemicolons: false,
  escapeNonAscii: false,
  escapeNonPrintableAscii: true,
  escapeCommon: false,
  escapeLinespace: true,
  newline: '\n',
  indent: 4,
  indentChar: ' ',
  exponentChar: 'E',
  preferIdentifierString: true,
  printEmptyChildren: false,
  printNullArgs: true,
  printNullProps: true
}

const KDL4J_PATH = path.join(__dirname, 'kdl-official', 'tests', 'test_cases')
const KDL4J_INPUT_PATH = path.join(KDL4J_PATH, 'input')
const kdl4jInput = fs.readdirSync(KDL4J_INPUT_PATH)

describe('Official test suite', function () {
  for (const file of kdl4jInput) {
    describe(file, function () {
      const input = fs.readFileSync(path.join(KDL4J_INPUT_PATH, file), 'utf8')
      const expectedPath = path.join(KDL4J_PATH, 'expected_kdl', file)
      const shouldFail = file.endsWith('_fail.kdl')

      if (!shouldFail) {
        if (KDL4J_BROKEN_OUTPUT_TESTS.has(file)) {
          it('parses', function () {
            const { output, errors } = parse(input)
            const expected = fs.readFileSync(expectedPath, 'utf8')
            const parsedExpected = parse(expected).output
            assert.deepStrictEqual(errors, [])
            assert.deepStrictEqual(output, parsedExpected)
          })
        } else {
          it('parses and formats', function () {
            const { output, errors } = parse(input)
            const expected = fs.readFileSync(expectedPath, 'utf8')
            assert.deepStrictEqual(errors, [])
            assert.strictEqual(format(output, KDL4J_OPTIONS), expected)
          })
        }
      } else {
        it('fails to parse', function () {
          const { errors } = parse(input)
          assert.notDeepStrictEqual(errors, [])
        })
      }
    })
  }
})

describe('Formatter', function () {
  // All code points up to U+FFFF, except for surrogates
  let string = ''
  for (let codePoint = 0; codePoint <= 0xFFFF; codePoint++) {
    if (codePoint < 0xD800 || codePoint > 0xDFFF) {
      string += String.fromCodePoint(codePoint)
    }
  }

  const document = prepareExpectations([{
    name: string,
    values: [string],
    properties: { [string]: string },
    tags: { name: string, values: [string], properties: { [string]: string } }
  }])

  const formatOptions = {
    'default options': {},
    'all escape options turned off': {
      escapeNonPrintableAscii: false,
      escapeCommon: false,
      escapeLinespace: false
    }
  }

  for (const [name, options] of Object.entries(formatOptions)) {
    it(`formats all code points with ${name}`, function () {
      const { output, errors } = parse(format(document, options))

      if (errors.length) {
        throw errors[0]
      }

      assert.deepStrictEqual(output, document)
    })
  }

  it('escapes code points above U+FFFF', function () {
    const document = prepareExpectations([{ values: ['\u{1F600}'] }])
    assert.strictEqual(format(document, { escapeNonAscii: true }), 'node "\\u{1f600}"\n')
    assert.strictEqual(format(document, { escapes: { 0x1F600: true } }), 'node "\\u{1f600}"\n')
    assert.strictEqual(format(document, { escapes: { 0xD83D: true } }), 'node "\u{1F600}"\n')
  })
})
