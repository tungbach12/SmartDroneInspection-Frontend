import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('exposes the page title as the main heading and renders its actions', () => {
    render(
      <PageHeader
        title="Inspection reports"
        subtitle="Review and release completed inspections"
        actions={<button type="button">Create report</button>}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Inspection reports' })).not.toBeNull();
    expect(screen.getByText('Review and release completed inspections')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Create report' })).not.toBeNull();
  });

  it('orders the main heading before header actions cleanly without reversing the mobile column', () => {
    const { container } = render(
      <PageHeader
        title="Platform accounts"
        actions={<button type="button">New account</button>}
      />,
    );

    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    const heading = screen.getByRole('heading', { level: 1, name: 'Platform accounts' });
    const action = screen.getByRole('button', { name: 'New account' });
    expect(heading.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(window.getComputedStyle(header!).flexDirection).not.toBe('column-reverse');
  });
});
