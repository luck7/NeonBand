export const FM_OPERATOR_COUNT = 6
export const FM_ALGORITHM_COUNT = 8

export const FM_OPERATOR_RATIOS: readonly number[] = [1, 2, 3, 4, 5, 6]
export const FM_OPERATOR_LEVELS: readonly number[] = [1, 0.65, 0.45, 0.35, 0.25, 0.2]

export interface FMAlgorithmDefinition {
  id: number
  name: string
  /** Rows are destination operators; columns are modulation sources. */
  matrix: readonly (readonly number[])[]
  carriers: readonly number[]
}

type Connections = readonly (readonly number[])[]

function makeMatrix(connections: Connections): readonly (readonly number[])[] {
  return Array.from({ length: FM_OPERATOR_COUNT }, (_, destination) =>
    Array.from({ length: FM_OPERATOR_COUNT }, (_, source) =>
      connections[destination]?.includes(source) ? 1 : 0,
    ),
  )
}

function definition(
  id: number,
  name: string,
  connections: Connections,
  carriers: readonly number[],
): FMAlgorithmDefinition {
  return { id, name, matrix: makeMatrix(connections), carriers }
}

/**
 * Eight DX-inspired six-operator routing matrices. Sources always precede
 * destinations so a block can be evaluated without feedback or allocation.
 */
export const FM_ALGORITHMS: readonly FMAlgorithmDefinition[] = [
  definition(1, 'Stack', [[], [0], [1], [2], [3], [4]], [5]),
  definition(2, 'Parallel', [[], [], [], [], [], []], [0, 1, 2, 3, 4, 5]),
  definition(3, 'Dual stack', [[], [0], [], [2], [], [3]], [1, 5]),
  definition(4, 'Two chains', [[], [0], [], [2], [3], []], [1, 4]),
  definition(5, 'Cross route', [[], [0], [1], [], [2], [3]], [3, 5]),
  definition(6, 'FM pair', [[], [0], [1], [], [], []], [2, 3, 4, 5]),
  definition(7, 'Sparse', [[], [], [0], [1], [], [2]], [1, 4, 5]),
  definition(8, 'Wide', [[], [0], [], [1], [2], []], [1, 3, 4, 5]),
]

export function getFMAlgorithm(id: number): FMAlgorithmDefinition {
  const index = Math.min(FM_ALGORITHM_COUNT, Math.max(1, Math.round(id))) - 1
  return FM_ALGORITHMS[index] ?? FM_ALGORITHMS[0]
}
