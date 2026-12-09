import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CategoryScopeBar } from './CategoryScopeBar';

describe('CategoryScopeBar', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders a compact select filter showing full inspection item labels and counts', () => {
    const onChange = vi.fn();
    render(
      <CategoryScopeBar
        value="item-2"
        onChange={onChange}
        ariaLabel="Inspection items"
        options={[
          { key: 'ALL', label: 'All', count: 5 },
          {
            key: 'item-1',
            label: 'Industrial Metal Roofing, Fasteners & Rust / Leakage Points',
            count: 2,
          },
          {
            key: 'item-2',
            label: 'Pre-Engineered Steel Roof Trusses, Perimeter Columns & Roof Louvers',
            count: 3,
          },
        ]}
      />,
    );

    const combo = screen.getByRole('combobox', { name: 'Inspection items' });
    expect(combo.textContent).toContain(
      'Pre-Engineered Steel Roof Trusses, Perimeter Columns & Roof Louvers (3)',
    );

    fireEvent.mouseDown(combo);
    const firstItemOption = screen.getByRole('option', {
      name: /Industrial Metal Roofing, Fasteners & Rust \/ Leakage Points/,
    });
    expect(firstItemOption.textContent).toContain('(2)');
    fireEvent.click(firstItemOption);
    expect(onChange).toHaveBeenCalledWith('item-1');
  });
});
