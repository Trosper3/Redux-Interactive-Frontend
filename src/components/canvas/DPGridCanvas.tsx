import React from 'react';
import { CanvasProps } from './canvasRegistry';

export const DPGridCanvas: React.FC<CanvasProps> = ({ stepFrame, problemId }) => {
  if (!stepFrame?.state) return null;
  
  const { dp_table, decision_matrix, active_pointer, current_item, current_value, current_weight, packed_weight, best_value, rows, numbers, target, formula, base, encodedItems, canReduce, summary } = stepFrame.state as any;
  const [activeRow, activeCol] = Array.isArray(active_pointer) ? active_pointer : [undefined, undefined];
  const capacityCount = Array.isArray(dp_table?.[0]) ? Math.max(0, dp_table[0].length - 1) : 0;
  const capacityHeaders = Array.from({ length: capacityCount + 1 }, (_, index) => index);
  const isSubsetSum = problemId === 'subset-sum';
  const axisLabel = isSubsetSum ? 'sum' : 'w';
  const rowHeaderLabel = isSubsetSum ? 'Number' : 'Item';
  const targetColumnIndex = isSubsetSum ? capacityCount : -1;
  const targetReached = isSubsetSum && Boolean(dp_table?.[dp_table.length - 1]?.[targetColumnIndex]);

  if (isSubsetSum && !Array.isArray(dp_table) && Array.isArray(numbers) && typeof target === 'number') {
    const targetItems = Array.isArray(encodedItems) ? encodedItems : [];
    return (
      <div style={{ overflow: 'auto', maxHeight: '500px', border: '1px solid #424242', borderRadius: 10, padding: 16, background: '#1a1a1a', color: '#e0e0e0' }}>
        <div style={{ marginBottom: 12, color: '#90caf9', fontSize: '12px' }}>
          <div><strong>Encoding:</strong> {formula || 'a_i = w_i + B·v_i'}</div>
          {typeof base === 'number' && <div><strong>Base B:</strong> {base}</div>}
          {typeof target === 'number' && <div><strong>Target sum:</strong> {target}</div>}
          {summary && <div style={{ marginTop: 4 }}>{summary}</div>}
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {targetItems.map((item: any) => (
            <div key={item.name} style={{ padding: '10px 12px', borderRadius: 8, background: '#242424', border: '1px solid #424242' }}>
              <div style={{ fontWeight: 700, color: '#fff' }}>{item.name}</div>
              <div style={{ fontSize: '12px', color: '#b0bec5' }}>w={item.weight}, v={item.value}, encoded={item.encoded}</div>
            </div>
          ))}
        </div>
        {canReduce === false && (
          <div style={{ marginTop: 12, color: '#ef9a9a' }}>Reduction not available for this instance.</div>
        )}
      </div>
    );
  }
  
  return (
    <div style={{ overflow: 'auto', maxHeight: '500px', border: '1px solid #424242', borderRadius: 10, padding: 12, background: '#1a1a1a' }}>
      {(current_item || best_value !== undefined) && (
        <div style={{ marginBottom: 12, fontSize: '12px', color: '#90caf9' }}>
          {current_item && <div>Item: {current_item}</div>}
          {current_weight !== undefined && <div>Weight: {current_weight}</div>}
          {current_value !== undefined && <div>Value: {current_value}</div>}
          {packed_weight !== undefined && <div>Packed weight: {packed_weight}</div>}
          {best_value !== undefined && <div>Best value: {best_value}</div>}
        </div>
      )}
      <table style={{ borderCollapse: 'collapse', fontSize: '12px', minWidth: '100%', background: '#242424' }}>
        <thead>
          <tr>
            <th style={{ position: 'sticky', left: 0, zIndex: 1, background: '#333333', color: '#e0e0e0', padding: '8px 10px', border: '1px solid #424242', textAlign: 'left' }}>{rowHeaderLabel}</th>
            {capacityHeaders.map(capacity => {
              const isTargetColumn = isSubsetSum && capacity === targetColumnIndex;
              return (
              <th
                key={capacity}
                style={{
                  background: isTargetColumn ? (targetReached ? '#2e7d32' : '#455a64') : '#333333',
                  color: '#e0e0e0',
                  padding: '8px 10px',
                  border: '1px solid #424242',
                  minWidth: 42,
                  fontWeight: isTargetColumn ? 700 : 500,
                }}
              >
                {isTargetColumn ? `target (${axisLabel}=${capacity})` : `${axisLabel}=${capacity}`}
              </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
        {dp_table.map((row: number[], i: number) => {
          const rowLabel = rows?.[i]?.item || (i === 0 ? 'Base' : `${rowHeaderLabel} ${i}`);
          return (
          <tr key={i} style={{ background: i % 2 === 0 ? '#1e1e1e' : '#262626' }}>
            <th style={{ position: 'sticky', left: 0, zIndex: 1, background: i % 2 === 0 ? '#1e1e1e' : '#262626', color: '#b0bec5', padding: '8px 10px', border: '1px solid #424242', textAlign: 'left', fontWeight: 600 }}>
              {rowLabel}
            </th>
            {row.map((val: any, j: number) => {
              const isActive = activeRow === i && activeCol === j;
              const isIncluded = decision_matrix?.[i]?.[j];
              const isTargetCell = isSubsetSum && j === targetColumnIndex;
              const isTargetHit = isTargetCell && Boolean(val);

              // Render booleans (subset-sum) as checkmark/blank for readability
              const display = typeof val === 'boolean' ? (val ? '✓' : '') : String(val);

              // Use same color theme as Knapsack (green accents for included/active)
              const includedBg = '#2d5016';
              const activeBg = '#558b2f';
              const targetBg = '#2e7d32';
              const textColor = (isActive || isIncluded) ? '#fff9c4' : '#e0e0e0';

              return (
                <td key={j} style={{
                  width: '40px', height: '30px', textAlign: 'center',
                  border: '1px solid #424242',
                  backgroundColor: isActive ? activeBg : (isTargetHit ? targetBg : (isIncluded ? includedBg : 'transparent')),
                  color: textColor,
                  fontWeight: isIncluded || isActive || isTargetHit ? 'bold' : 'normal',
                  fontSize: typeof val === 'boolean' ? '16px' : undefined,
                }}>
                  {display}
                </td>
              );
            })}
          </tr>
          );
        })}
        </tbody>
      </table>
    </div>
  );
};