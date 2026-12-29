import { describe, expect, it } from 'vitest'
import { FM_ALGORITHMS, FM_OPERATOR_COUNT, getFMAlgorithm } from '../fmAlgorithms'
import { FMOperator } from './fm'
import type { ADSRParameters } from '../synthParameters'

const parameters: ADSRParameters = { attack: 0.001, decay: 0.01, sustain: 0.5, release: 0.01 }

describe('FM synthesis', () => {
  it('defines eight six-operator algorithm matrices with acyclic routes', () => {
    expect(FM_ALGORITHMS).toHaveLength(8)
    for (const algorithm of FM_ALGORITHMS) {
      expect(algorithm.matrix).toHaveLength(FM_OPERATOR_COUNT)
      expect(algorithm.carriers.length).toBeGreaterThan(0)
      algorithm.matrix.forEach((row, destination) => {
        expect(row).toHaveLength(FM_OPERATOR_COUNT)
        row.forEach((connection, source) => {
          if (connection) expect(source).toBeLessThan(destination)
        })
      })
    }
    expect(getFMAlgorithm(99).id).toBe(8)
  })

  it('renders finite operator samples and releases its envelope', () => {
    const operator = new FMOperator(2, 0.5)
    operator.setFrequency(220)
    operator.noteOn()
    for (let index = 0; index < 100; index += 1) {
      expect(Number.isFinite(operator.process(44100, 0.2, 2, parameters))).toBe(true)
    }
    operator.noteOff()
    let output = 1
    for (let index = 0; index < 1000; index += 1) {
      output = operator.process(44100, 0, 0, parameters)
    }
    expect(Math.abs(output)).toBeLessThan(0.001)
  })
})
