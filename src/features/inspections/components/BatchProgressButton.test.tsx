import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BatchProgressButton } from './BatchProgressButton';

afterEach(() => {
  cleanup();
});

describe('BatchProgressButton', () => {
  it('renders idle label with 0% progress fill and fires onClick', () => {
    const onClick = vi.fn();
    render(
      <BatchProgressButton
        kind="analyze"
        variant="contained"
        busy={false}
        done={false}
        completed={0}
        total={4}
        disabled={false}
        label="Analyze all images (4)"
        onClick={onClick}
      />,
    );

    const button = screen.getByRole('button', { name: 'Analyze all images (4)' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(screen.getByTestId('batch-progress-fill-analyze').style.width).toBe('0%');

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows at least 12% fill when busy at 0/4 and scales smoothly as items finish', () => {
    const { rerender } = render(
      <BatchProgressButton
        kind="draft"
        variant="outlined"
        busy
        done={false}
        completed={0}
        total={4}
        disabled
        label="Drafting notes (0/4)…"
        onClick={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Drafting notes (0/4)…' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByTestId('batch-progress-fill-draft').style.width).toBe('12%');

    rerender(
      <BatchProgressButton
        kind="draft"
        variant="outlined"
        busy
        done={false}
        completed={2}
        total={4}
        disabled
        label="Drafting notes (2/4)…"
        onClick={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Drafting notes (2/4)…' })).toBeTruthy();
    expect(screen.getByTestId('batch-progress-fill-draft').style.width).toBe('50%');
  });

  it('fills to 100% in the brief done confirmation state', () => {
    render(
      <BatchProgressButton
        kind="analyze"
        variant="contained"
        busy={false}
        done
        completed={4}
        total={4}
        disabled
        label="Analyzed 4/4"
        onClick={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Analyzed 4/4' }) as HTMLButtonElement;
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(screen.getByTestId('batch-progress-fill-analyze').style.width).toBe('100%');
  });
});
