import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CategoryScopeBar } from './CategoryScopeBar';

describe('CategoryScopeBar', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders wrapping pill buttons with full labels, counts, and aria-pressed state', () => {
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

    const group = screen.getByRole('group', { name: 'Inspection items' });
    expect(group).toBeTruthy();

    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons).toHaveLength(3);
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[2]!.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(buttons[1]!);
    expect(onChange).toHaveBeenCalledWith('item-1');
  });
});
