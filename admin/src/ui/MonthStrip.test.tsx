import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonthStrip } from './MonthStrip';

describe('MonthStrip', () => {
  it('marks the months inside a window, wrapping past December', () => {
    render(<MonthStrip label="Plains" windows={[[11, 2]]} word="sow" />);
    const marked = screen.getAllByLabelText(/: sow$/).map((c) => c.getAttribute('aria-label'));
    expect(marked).toEqual(['Jan: sow', 'Feb: sow', 'Nov: sow', 'Dec: sow']);
    expect(screen.getByLabelText('Mar: —')).toBeInTheDocument();
    expect(screen.getByText('Plains')).toBeInTheDocument();
  });

  it('marks several windows', () => {
    render(<MonthStrip label="Hills" windows={[[3, 4], [7, 7]]} word="bloom" />);
    expect(screen.getAllByLabelText(/: bloom$/)).toHaveLength(3);
  });
});
