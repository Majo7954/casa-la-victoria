import type { ReactNode, Key } from 'react';
import './Table.css';
export interface TableColumn<T> { key: string; label: string; render: (row: T) => ReactNode; }
export function Table<T>({ columns, rows, rowKey, label, emptyMessage = 'No se encontraron registros.' }: {
  columns: TableColumn<T>[]; rows: T[]; rowKey: (row: T) => Key; label: string; emptyMessage?: string;
}) {
  return <div className="ui-table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table className="ui-table" aria-label={label}><thead><tr>{columns.map(c => <th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map(row => <tr key={rowKey(row)}>{columns.map(c => <td key={c.key}>{c.render(row)}</td>)}</tr>) : <tr><td className="ui-table-empty" colSpan={columns.length}>{emptyMessage}</td></tr>}</tbody></table>
  </div>;
}
