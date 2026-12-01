import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

// Mock fetch cleanly so tests use deterministic fallback data without network flakiness
vi.stubGlobal(
  'fetch',
  vi.fn(() => Promise.reject(new Error('offline test mode'))),
);

describe('RescueLens AI Frontend', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('supports keyboard navigation, /evaluation-evidence route, and Back to Mission Dashboard button', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /Turn aerial intelligence into life-saving action\./i }),
    ).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    const evidenceButton = within(nav).getByRole('button', { name: /Evaluation Evidence/i });
    evidenceButton.focus();
    expect(evidenceButton).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(window.location.pathname).toBe('/evaluation-evidence');
    expect(
      screen.getByRole('heading', { name: /Evaluation Evidence & Quality Assurance/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Mission Dashboard/i }));
    expect(window.location.pathname).toBe('/dashboard');
    expect(screen.getByRole('region', { name: /Ordered priority incidents/i })).toBeInTheDocument();
  });

  it('sorts priority alerts highest score first, filters detections, and keeps dashboard focused on disaster ops', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Launch Demo Mission/i }));

    // Ensure no evaluation/testing/processing-strategy cards sit on the main dashboard
    expect(screen.queryByText(/Processing Strategy/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/18 \/ 18 Passed/i)).not.toBeInTheDocument();

    // Sidebar navigation link to Evaluation Evidence must exist
    const sidebar = screen.getByRole('complementary', {
      name: /Mission controls, system status, and export tools/i,
    });
    expect(
      within(sidebar).getByRole('button', { name: /Evaluation Evidence/i }),
    ).toBeInTheDocument();

    const queueSection = screen.getByRole('region', { name: /Ordered priority incidents/i });
    const items = within(queueSection).getAllByRole('listitem');
    expect(items.length).toBeGreaterThanOrEqual(3);

    const scores = items.map((li) => {
      const match = li.textContent?.match(/\((\d+)\)/);
      return match ? Number(match[1]) : 0;
    });

    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i - 1]).toBeGreaterThanOrEqual(scores[i]);
    }
    expect(scores[0]).toBeGreaterThanOrEqual(80);

    // Detection filtering by object type
    const objectSelect = screen.getByLabelText(/Filter by object type/i);
    await user.selectOptions(objectSelect, 'vehicle');
    const filteredItems = within(queueSection).getAllByRole('listitem');
    expect(filteredItems.length).toBe(2);
  });

  it('displays clear accessible validation error on unsupported upload file', async () => {
    const user = userEvent.setup();
    render(<App />);

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    await user.click(within(nav).getByRole('button', { name: /Data Input/i }));

    const mediaInput = screen.getByLabelText(/UAV video or image file/i);
    const badFile = new File(['malicious'], 'malware.exe', { type: 'application/octet-stream' });

    fireEvent.change(mediaInput, { target: { files: [badFile] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Unsupported file type/i);
  });

  it('renders all 6 sections on Evaluation Evidence & Quality Assurance page', async () => {
    window.history.replaceState({}, '', '/evaluation-evidence');
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /Evaluation Evidence & Quality Assurance/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Section 1 — Hackathon Deliverables/i)).toBeInTheDocument();
    expect(screen.getByText(/Section 2 — Automated Testing/i)).toBeInTheDocument();
    expect(screen.getByText(/18 \/ 18 Passed/i)).toBeInTheDocument();
    expect(screen.getByText('Demo test evidence')).toBeInTheDocument();
    expect(screen.getByText(/Section 3 — Security/i)).toBeInTheDocument();
    expect(screen.getByText(/Section 4 — Accessibility/i)).toBeInTheDocument();
    expect(screen.getByText(/Section 5 — Efficiency/i)).toBeInTheDocument();
    expect(screen.getByText(/Section 6 — Technology Stack/i)).toBeInTheDocument();
    expect(screen.getByText(/±3\.8 m/i)).toBeInTheDocument();
  });

  it('creates explainable resource allocator output and supports accessible incident list', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Launch Demo Mission/i }));

    const allocator = screen.getByRole('region', { name: /Emergency resource allocator/i });
    expect(within(allocator).getByText(/Pending Human Operator Approval/i)).toBeInTheDocument();

    const generateBtn = within(allocator).getByRole('button', {
      name: /Generate Allocation Plan/i,
    });
    await user.click(generateBtn);

    expect(within(allocator).getByText(/Zone A scored/i)).toBeInTheDocument();
    expect(within(allocator).getByText(/det_001/i)).toBeInTheDocument();

    const approveBtn = within(allocator).getByRole('button', {
      name: /Human Approval Required: Finalize Dispatch/i,
    });
    await user.click(approveBtn);
    expect(within(allocator).getByText(/Approved & Finalized by Operator/i)).toBeInTheDocument();

    // Accessible list toggle works via keyboard/click
    await user.click(screen.getByRole('button', { name: /Accessible List$/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});
