// Shared sidebar for all mockup pages (rendered client-side, no build needed).
const A = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const ICON = {
  grid:`<svg ${A}><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>`,
  wallet:`<svg ${A}><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><circle cx="17" cy="14.5" r="1.1"/></svg>`,
  cash:`<svg ${A}><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v6M18 9v6"/></svg>`,
  receipt:`<svg ${A}><path d="M6 3h12v18l-2.5-1.8L13 21l-2.5-1.8L8 21l-2.5-1.8z"/><path d="M9 8h6M9 12h5"/></svg>`,
  bank:`<svg ${A}><path d="M3 9l9-5 9 5"/><path d="M5 9v8M9 9v8M15 9v8M19 9v8"/><path d="M3 20h18"/></svg>`,
  check:`<svg ${A}><circle cx="12" cy="12" r="9"/><path d="M8 12l2.8 2.8L16 9"/></svg>`,
  chart:`<svg ${A}><path d="M4 5v14h16"/><rect x="7" y="11" width="3" height="5" rx="1"/><rect x="12" y="8" width="3" height="8" rx="1"/><rect x="17" y="13" width="3" height="3" rx="1"/></svg>`,
  chat:`<svg ${A}><path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>`,
  book:`<svg ${A}><path d="M6 4h11a2 2 0 0 1 2 2v14H8a2 2 0 0 1-2-2z"/><path d="M6 17h13"/><path d="M10 4v13"/></svg>`,
  building:`<svg ${A}><rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2"/></svg>`,
  branch:`<svg ${A}><circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M6 8v2a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V8M12 13v3"/></svg>`,
  sliders:`<svg ${A}><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="12" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg>`,
  target:`<svg ${A}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`
};
function item(active, key, href, label, icon, badge){
  const cls = active === key ? 'nav-item active' : 'nav-item';
  const b = badge ? `<span class="nav-badge">${badge}</span>` : '';
  return `<a class="${cls}" href="${href}">${ICON[icon]}<span>${label}</span>${b}</a>`;
}
function sidebar(active){
  return `
  <div class="brand">
    <div class="logo">S</div>
    <div><div class="name">SPM</div><div class="sub">Small Payments Mgmt</div></div>
  </div>
  ${item(active,'dashboard','dashboard.html','Dashboard','grid')}
  ${item(active,'wallet','my-wallet.html','My Wallet','wallet')}
  ${item(active,'pc','voucher.html','Petty Cash','cash')}
  ${item(active,'expenses','expenses.html','Expenses','receipt')}
  ${item(active,'payouts','payouts.html','Payouts','bank')}
  ${item(active,'budgets','budget.html','Budgets','target')}
  ${item(active,'approvals','approve.html','Approvals','check','5')}
  ${item(active,'reports','reports.html','Reports','chart')}
  ${item(active,'assistant','assistant.html','Assistant','chat')}
  <div class="nav-label">Configuration</div>
  ${item(active,'coa','chart-of-accounts.html','Chart of Accounts','book')}
  ${item(active,'vendors','vendor-master.html','Vendors','building')}
  ${item(active,'branches','#','Branches','branch')}
  ${item(active,'matrices','approval-matrix.html','Approval Matrices','sliders')}
  <div class="side-foot">
    <div class="ava">AG</div>
    <div><div class="who">Arun George</div><div class="role">Finance Manager · Nairobi HQ</div></div>
  </div>`;
}
function mountSidebar(active){
  document.getElementById('side').innerHTML = sidebar(active);
}
