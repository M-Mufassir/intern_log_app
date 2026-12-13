import type { WeekFormData } from '../src/types';

// Gradient SVG placeholders are generated at runtime as data URIs so the preview needs no external files.
function fakePhoto(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},60%,45%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},60%,30%)"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="400" y="320" font-size="54" fill="#fff" text-anchor="middle" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export const sampleWeek: WeekFormData = {
  name: 'Kavindu Perera',
  studentId: 'IT23001234',
  internshipTitle: 'Network & Systems Engineering Intern',
  specialisation: 'Computer Systems & Network Engineering',
  supervisorName: '',
  supervisorComments: '',
  rows: [
    {
      dateLabel: '17 Aug 2026',
      lines: [
        'Attended the weekly engineering stand-up and reviewed the sprint backlog for the internal operations portal.',
        'Documented the REST API requirements and database schema for tracking field site inspections.',
      ],
      images: [],
    },
    {
      dateLabel: '18 Aug 2026',
      lines: [
        'Created a system architecture diagram mapping the client onboarding and site-survey workflow.',
        'Visited a branch office with a senior engineer to troubleshoot a router uplink issue. Identified a misconfigured VLAN trunk and updated the switch port profile to restore connectivity.',
      ],
      images: [
        { uri: fakePhoto('Proof 1', 210), caption: 'Workflow diagram' },
        { uri: fakePhoto('Proof 2', 25), caption: 'Rack uplink check' },
        { uri: fakePhoto('Proof 3', 130), caption: 'L3 switch config' },
      ],
    },
    {
      dateLabel: '19 Aug 2026',
      lines: ['Followed up with the infrastructure team to verify pending site readiness checklists and update ticket statuses.'],
      images: [],
    },
    {
      dateLabel: '20 Aug 2026',
      lines: [
        'Initialized the project repository, configured TypeScript linting, and built the first CRUD endpoints for site records.',
        'Tested authentication flows locally and verified error handling for offline timeout scenarios.',
      ],
      images: [fakePhoto('A', 300), fakePhoto('B', 60), fakePhoto('C', 180), fakePhoto('D', 330), fakePhoto('E', 90)],
    },
    {
      dateLabel: '21 Aug 2026',
      lines: [
        'Designed the multi-stage workflow model covering intake, feasibility review, site survey, approval, implementation, testing, handover, and sign-off, ensuring each stage validates required fields before transition.',
        'Presented a live demo of the prototype during the Friday team review and noted feedback for next week.',
      ],
      images: [],
    },
  ],
};

/** Stress test: very long text + 5 photos on several days, to check pagination. */
export const stressWeek: WeekFormData = {
  ...sampleWeek,
  rows: sampleWeek.rows.map((r, i) => ({
    ...r,
    lines: [...r.lines, ...r.lines, ...r.lines],
    images: i % 2 === 0 ? [fakePhoto('1', 10), fakePhoto('2', 70), fakePhoto('3', 140), fakePhoto('4', 210), fakePhoto('5', 280)] : r.images,
  })),
  supervisorComments: 'Good progress this week.',
};

export const blankWeek: WeekFormData = {
  name: '',
  studentId: '',
  internshipTitle: '',
  specialisation: '',
  supervisorName: '',
  supervisorComments: '',
  rows: [],
};
