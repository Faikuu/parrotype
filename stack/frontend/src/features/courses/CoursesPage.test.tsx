import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import CoursesPage from './CoursesPage';
import { COURSES_STORAGE_KEY } from './courseProgress';
import { useCourseRun } from './courseRun';

beforeEach(() => {
  localStorage.clear();
  useCourseRun.getState().take();
});

function renderPage() {
  return render(
    <MemoryRouter>
      <CoursesPage />
    </MemoryRouter>,
  );
}

describe('CoursesPage', () => {
  it('unlocks the next course once the previous one is passed', () => {
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify({ 'js-01': { passed: true, bestWpm: 30, bestAcc: 96 } }));
    renderPage();
    const items = within(screen.getByRole('list', { name: 'Courses' })).getAllByRole('listitem');
    expect(within(items[0]!).getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(within(items[1]!).getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(within(items[2]!).getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('keeps every course after the first locked when nothing is passed', () => {
    renderPage();
    const items = within(screen.getByRole('list', { name: 'Courses' })).getAllByRole('listitem');
    expect(within(items[0]!).getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(within(items[1]!).getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('starts an unlocked course: the test page takes it next', async () => {
    const user = userEvent.setup();
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify({ 'js-01': { passed: true, bestWpm: 30, bestAcc: 96 } }));
    renderPage();
    const items = within(screen.getByRole('list', { name: 'Courses' })).getAllByRole('listitem');
    await user.click(within(items[1]!).getByRole('button', { name: 'Start' }));
    expect(useCourseRun.getState().run?.id).toBe('js-02');
    expect(useCourseRun.getState().run?.language).toBe('js');
  });
});
