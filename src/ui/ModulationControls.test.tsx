import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { defaultModulationMatrix, sanitizeModulationMatrix } from '../engine/modulation'
import { ModulationControls } from './ModulationControls'

describe('ModulationControls', () => {
  it('uses concise route labels without exposing internal route IDs', () => {
    const routeId = 'route-with-a-long-internal-identifier-1234567890'
    const matrix = sanitizeModulationMatrix({
      ...defaultModulationMatrix,
      routes: [{ id: routeId, source: 'lfo1', target: 'cutoff', depth: 0.25 }],
    })
    const { container, getByRole, queryByText } = render(
      <ModulationControls matrix={matrix} onChange={vi.fn()} />,
    )

    expect(getByRole('combobox', { name: '路由 1 源' })).toBeInTheDocument()
    expect(getByRole('combobox', { name: '路由 1 目标' })).toBeInTheDocument()
    expect(getByRole('slider', { name: '路由 1 深度' })).toBeInTheDocument()
    expect(getByRole('button', { name: '删除路由 1' })).toBeInTheDocument()
    expect(queryByText(routeId)).not.toBeInTheDocument()
    expect(container.querySelector(`[data-route-id="${routeId}"]`)).toBeInTheDocument()
  })
})
