// @vitest-environment jsdom
// End-to-end UI tests: play complete challenges through the real React app.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { createProfile, getActiveProfile } from '../src/state/store';

beforeEach(() => {
  window.scrollTo = (() => {}) as any;
  if (!getActiveProfile()) createProfile('Tester', '#3b5bdb', 'grade6');
});
afterEach(cleanup);

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
function answer(value: string) {
  const step = document.querySelector('.work-step.active, .stage-box:not([class*="st-"])') as HTMLElement;
  const input = within(step).getByRole('textbox');
  fireEvent.change(input, { target: { value } });
  fireEvent.click(within(step).getByRole('button', { name: 'Check' }));
}

describe('Guided Thinking, end to end', () => {
  it('plans with guided help, carries an error forward, and scores the reasoning', async () => {
    window.location.hash = '#/play/G6-G-01?mode=guided';
    render(<App />);
    expect(screen.getByText('Stage 1 · Plan your solution')).toBeTruthy();
    // Exhaust the plan hints, then let guided help place every card
    for (let i = 0; i < 2; i++) click(/^Hint/);
    for (let i = 0; i < 4; i++) click('Place the next card for me');
    click('Check my plan');
    expect(screen.getByText(/Your plan works/)).toBeTruthy();
    click(/Start solving/);

    // Answer by card (order may vary). Slip on the step height (4 instead of 3) and keep it;
    // later steps use the slipped value and must earn carried-forward credit.
    const plan: Record<string, string> = { 'missing vertical': '4', 'bottom rectangle': '50', 'top rectangle': '24', 'Add the areas': '74' };
    for (let i = 0; i < 4; i++) {
      const card = document.querySelector('.work-step.active .step-card-text')!.textContent!;
      const key = Object.keys(plan).find((k) => card.includes(k))!;
      answer(plan[key]);
      if (key === 'missing vertical') {
        expect(document.querySelector('.feedback.bad')).toBeTruthy();
        click(/Keep my answer/);
      }
    }
    expect(screen.getAllByText(/carried forward/).length).toBeGreaterThan(0);
    click(/Check & reflect/);
    // Final: 4.5 x 74 = 333 consistent with own work
    answer('333');
    expect(screen.getByText(/follows correctly from your earlier work/)).toBeTruthy();
    answer('68');
    click(/See my results/);
    expect(screen.getByText('Your reasoning report')).toBeTruthy();
    const total = Number(document.querySelector('.score-num')!.textContent);
    expect(total).toBeGreaterThan(50); // reasoning credit despite an early slip
    expect(total).toBeLessThan(90);
    expect(getActiveProfile()!.attempts.at(-1)!.steps.some((s) => s.status === 'ecf')).toBe(true);
  });
});

describe('Select & Arrange, end to end', () => {
  it('flags a distractor, then accepts the multiplier method', () => {
    window.location.hash = '#/play/G7-RP-01?mode=select';
    render(<App />);
    const add = (text: RegExp) => fireEvent.click(screen.getByRole('button', { name: text }));
    add(/25% − 20% = a 5% increase/);
    click('Check my plan');
    expect(screen.getByText(/isn't needed|aren't needed/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from plan' }));
    add(/multiplier for a 20% decrease/); // independent steps in either order
    add(/multiplier for a 25% increase/);
    add(/Combine the two multipliers/);
    add(/Apply the combined multiplier/);
    click('Check my plan');
    expect(screen.getByText(/Your plan works/)).toBeTruthy();
    click(/Start solving/);
    answer('0.8');
    answer('125%'); // percent notation accepted for 1.25
    answer('1');
    answer('$80');
    click(/Check & reflect/);
    fireEvent.click(screen.getByLabelText(/exactly/));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    answer('100');
    click(/See my results/);
    expect(Number(document.querySelector('.score-num')!.textContent)).toBeGreaterThan(80);
  });
});

describe('banks render', () => {
  for (const hash of ['#/', '#/challenges', '#/skills', '#/skills/pythagorean-theorem', '#/skills/topic/grade6/6.RP', '#/strategies', '#/strategies/work-backward', '#/problems', '#/problems/IM1-GPE-01', '#/review', '#/progress'])
    it(`renders ${hash}`, () => {
      window.location.hash = hash;
      const { container } = render(<App />);
      act(() => {});
      expect(container.querySelector('h1')).toBeTruthy();
      cleanup();
    });
});
