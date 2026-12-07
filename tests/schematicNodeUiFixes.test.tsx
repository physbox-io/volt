// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Node, NodeProps } from '@xyflow/react';

vi.mock('@xyflow/react', () => ({
  Position: { Left: 'left', Right: 'right', Top: 'top', Bottom: 'bottom' },
  Handle: ({ type, position, id }: { type: string; position: string; id: string }) => (
    <div data-handle-type={type} data-handle-pos={position} data-handle-id={id} />
  ),
  NodeResizer: () => null,
  useReactFlow: () => ({ setNodes: vi.fn() }),
}));

const { ScopeNode } = await import('../src/components/nodes/ScopeNode');
const { OpAmpNode } = await import('../src/components/nodes/OpAmpNode');
const { Timer555Node } = await import('../src/components/nodes/Timer555Node');
const { DesignatorContext } = await import('../src/components/nodes/designatorContext');

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function makeNodeProps<T extends Record<string, unknown>>(id: string, type: string, data: T): NodeProps<Node<T>> {
  return {
    id,
    type,
    data,
    selected: false,
    dragging: false,
    zIndex: 0,
    selectable: true,
    deletable: true,
    draggable: true,
    isConnectable: true,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
  } as NodeProps<Node<T>>;
}

function collectHandles(container: HTMLElement): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const el of Array.from(container.querySelectorAll('[data-handle-id]'))) {
    const id = el.getAttribute('data-handle-id')!;
    const type = el.getAttribute('data-handle-type')!;
    if (!map.has(id)) map.set(id, new Set());
    map.get(id)!.add(type);
  }
  return map;
}

describe('Schematic UI fixes (Scope grid & IC designator placement)', () => {
  it('ScopeNode draws 10 horizontal divisions and 4 vertical divisions matching tDiv/vDiv scale', () => {
    const points = Array.from({ length: 16 }, (_, i) => ({ t: i * 100, v: Math.sin(i) * 2 }));
    act(() => {
      root.render(
        <ScopeNode
          {...makeNodeProps('scope1', 'scope', {
            voltageData1: points,
          })}
        />,
      );
    });

    const svgs = host.querySelectorAll('svg');
    expect(svgs.length).toBe(2);
    const gridSvg = svgs[0];
    const lines = Array.from(gridSvg.querySelectorAll('line'));

    const vLines = lines.filter((l) => l.getAttribute('x1') === l.getAttribute('x2'));
    const hLines = lines.filter((l) => l.getAttribute('y1') === l.getAttribute('y2'));

    // 9 interior vertical lines => 10 horizontal divisions (10..90, stronger center at 50)
    expect(vLines.map((l) => Number(l.getAttribute('x1')))).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90]);
    const vCenter = vLines.find((l) => Number(l.getAttribute('x1')) === 50);
    expect(vCenter?.getAttribute('stroke-width')).toBe('0.5');
    for (const l of vLines) {
      if (Number(l.getAttribute('x1')) !== 50) {
        expect(l.getAttribute('stroke-width')).toBe('0.2');
      }
    }

    // 3 interior horizontal lines => 4 vertical divisions (15, 30, 45, stronger center at 30)
    expect(hLines.map((l) => Number(l.getAttribute('y1')))).toEqual([15, 30, 45]);
    const hCenter = hLines.find((l) => Number(l.getAttribute('y1')) === 30);
    expect(hCenter?.getAttribute('stroke-width')).toBe('0.5');

    // 1500 ms trace with autoTDiv=200ms/div (maxT=2000ms) ends at x=75.00 (7.5 of 10 divisions)
    expect(host.textContent).toContain('200ms/div');
    const polyline = svgs[1].querySelector('polyline');
    expect(polyline).toBeTruthy();
    const lastPt = polyline!.getAttribute('points')!.trim().split(' ').pop()!;
    expect(Number(lastPt.split(',')[0])).toBeCloseTo(75, 1);

    // Bidirectional handles preserved
    const handles = collectHandles(host);
    for (const id of ['ch1', 'ch2', 'gnd']) {
      expect(handles.get(id)).toEqual(new Set(['source', 'target']));
    }
  });

  it('OpAmpNode renders designator inside the triangle clear of top wires and keeps all bidirectional handles', () => {
    const designators = { op1: 'U1' };
    act(() => {
      root.render(
        <DesignatorContext.Provider value={designators}>
          <OpAmpNode {...makeNodeProps('op1', 'opamp', { model: 'ideal' })} />
        </DesignatorContext.Provider>,
      );
    });

    const svgTexts = Array.from(host.querySelectorAll('svg text')).map((el) => el.textContent);
    expect(svgTexts).toContain('U1');
    expect(svgTexts).toContain('LM358');
    // No external label floating above the symbol (`bottom-full`)
    expect(host.querySelector('.bottom-full')).toBeNull();

    const handles = collectHandles(host);
    for (const id of ['in_inv', 'in_non', 'out', 'vcc', 'vee']) {
      expect(handles.get(id)).toEqual(new Set(['source', 'target']));
    }
  });

  it('Timer555Node renders designator inside the IC header clear of top wires and keeps all bidirectional handles', () => {
    const designators = { t1: 'U2' };
    act(() => {
      root.render(
        <DesignatorContext.Provider value={designators}>
          <Timer555Node {...makeNodeProps('t1', 'timer555', {})} />
        </DesignatorContext.Provider>,
      );
    });

    expect(host.textContent).toContain('U2');
    expect(host.textContent).toContain('NE555');
    // No external label floating above the IC (`bottom-full`)
    expect(host.querySelector('.bottom-full')).toBeNull();

    const handles = collectHandles(host);
    for (const id of ['1', '2', '3', '4', '5', '6', '7', '8']) {
      expect(handles.get(id)).toEqual(new Set(['source', 'target']));
    }
  });
});
