import type { WeekFormData } from '../src/types';

// 1x1-ish gradient JPEG placeholders are generated at runtime as SVG data URIs so the preview needs no files.
function fakePhoto(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},60%,45%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},60%,30%)"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="400" y="320" font-size="54" fill="#fff" text-anchor="middle" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export const sampleWeek: WeekFormData = {
  name: 'Mohamed Mufassir Riswan',
  studentId: 'IT23650848',
  internshipTitle: 'Enterprise Solutions Intern',
  specialisation: 'Fiber Project Management',
  supervisorName: '',
  supervisorComments: '',
  rows: [
    {
      dateLabel: '17 Aug 2026',
      lines: [
        'Proposed a more efficient solution than Excel for managing enterprise projects, and was introduced to the team as a developer capable of building systems such as a project management platform.',
        'Attended a meeting with the Corporate Strategy Manager to discuss the architecture and requirements of the proposed Project Management System.',
      ],
      images: [],
    },
    {
      dateLabel: '18 Aug 2026',
      lines: [
        'Began implementing a complete workflow diagram to visualize how the system would function.',
        'Visited a client site to fix a router connected via a fiber-to-converter setup. As the client was already using a firewall, we proposed an alternative: providing a Layer 3 (L3) switch instead of a standard router, as it would offer better performance for their setup.',
      ],
      images: [
        { uri: fakePhoto('Proof 1', 210), caption: 'Workflow diagram' },
        { uri: fakePhoto('Proof 2', 25), caption: 'Fiber converter' },
        { uri: fakePhoto('Proof 3', 130), caption: 'L3 switch setup' },
      ],
    },
    {
      dateLabel: '19 Aug 2026',
      lines: ['Contacted the SLT agent to investigate the status of tie-up projects and obtain updates.'],
      images: [],
    },
    {
      dateLabel: '20 Aug 2026',
      lines: [
        'Finalized the basic requirements and began developing the system, initially scoped to Fiber and Microwave projects only.',
        'Created a GitHub repository, initialized the first commits, and installed the required dependencies.',
      ],
      images: [fakePhoto('A', 300), fakePhoto('B', 60), fakePhoto('C', 180), fakePhoto('D', 330), fakePhoto('E', 90)],
    },
    {
      dateLabel: '21 Aug 2026',
      lines: [
        'Designed the Project Management System architecture for fiber projects, defining sixteen stages: (1) Sales Pitch, (2) Solution Team Approval, (3) Transmission Feasibility, (4) Last Mile Feasibility, (5) Business Proposal, (6) Customer Confirmation, (7) Vendor Selection, (8) Survey Date from Customer, (9) Survey, (10) Customer Sign-off, (11) Transmission Cost, (12) Project Cost, (13) Sales Details, (14) Business Case, (15) Implementation, and (16) Completed / Billing Activation.',
        'Each stage was modeled as a distinct stage type with its own set of fields that must be completed before moving to the next stage.',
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
