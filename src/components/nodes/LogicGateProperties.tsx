import type { NodePropertiesProps } from './registry';
import { getLogicIcSpec, normalizeLogicIcFamily } from '../../utils/logicIcPackages';
import type { LogicIcFamily } from '../../types/nodes';

export function LogicGateProperties({ node, updateData }: NodePropertiesProps) {
  const family = normalizeLogicIcFamily(node.data.icFamily);
  const spec = getLogicIcSpec(node.type ?? 'nand', family);
  const supportsSingleGateSmd = node.type !== 'dff';

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
          Logic IC Family (PCB)
        </label>
        <select
          value={family}
          onChange={e => {
            updateData('icFamily', e.target.value as LogicIcFamily);
            updateData('packageId', undefined);
          }}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="74hc">74HC (DIP-14 / SOIC-14, auto-packed)</option>
          <option value="cd4000">CD4000 (DIP-14 / SOIC-14, 3–15V)</option>
          {supportsSingleGateSmd && (
            <option value="74lvc1g">74LVC1G (SOT-23-5 single-gate SMD)</option>
          )}
        </select>
        {spec && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Package: <strong>{spec.partNumber}</strong> ({spec.units.length} gate{spec.units.length > 1 ? 's' : ''}/IC,
            VCC pin {spec.vccPin}, GND pin {spec.gndPin}).
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
            VCC Net (optional)
          </label>
          <input
            type="text"
            placeholder="Auto"
            value={(node.data.vccNet as string) ?? ''}
            onChange={e => updateData('vccNet', e.target.value.trim() || undefined)}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-1.5 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
            GND Net (optional)
          </label>
          <input
            type="text"
            placeholder="Auto"
            value={(node.data.gndNet as string) ?? ''}
            onChange={e => updateData('gndNet', e.target.value.trim() || undefined)}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-1.5 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          />
        </div>
      </div>
    </div>
  );
}
