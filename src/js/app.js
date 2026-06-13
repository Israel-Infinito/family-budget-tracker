const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const SECTIONS = ['income','expenses','savings','investments'];

let now = new Date();
let curMonth = now.getMonth();
let curYear = now.getFullYear();
let data = JSON.parse(localStorage.getItem('familyBudget') || '{}');
let trendChart = null;

function mKey(m, y) { return y + '-' + String(m).padStart(2,'0'); }
function curKey() { return mKey(curMonth, curYear); }

function ensureMonth(k) {
  if (!data[k]) {
    data[k] = {
      income: [{desc:'Salary',amt:''},{desc:'Partner salary',amt:''}],
      expenses: [{desc:'Rent / Mortgage',amt:''},{desc:'Groceries',amt:''},{desc:'Utilities',amt:''},{desc:'Transport',amt:''}],
      savings: [{desc:'Emergency fund',amt:''}],
      investments: [{desc:'Pension / ISA',amt:''}],
      savingsGoal: ''
    };
  }
}

function save() { localStorage.setItem('familyBudget', JSON.stringify(data)); }

function fmt(n) { return '£' + Math.abs(n).toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2}); }

function renderRows(sec) {
  const k = curKey(); ensureMonth(k);
  const container = document.getElementById(sec + '-rows');
  container.innerHTML = '';
  data[k][sec].forEach((row, i) => {
    const div = document.createElement('div');
    div.className = 'row';
    div.innerHTML = `<input type="text" placeholder="Description" value="${row.desc||''}" oninput="setF('${sec}',${i},'desc',this.value)">
      <input type="number" placeholder="Amount (£)" value="${row.amt||''}" min="0" step="0.01" oninput="setF('${sec}',${i},'amt',this.value);recalc()">
      <button class="del" onclick="delRow('${sec}',${i})" title="Remove">&#215;</button>`;
    container.appendChild(div);
  });
}

function setF(sec, i, field, val) {
  const k = curKey();
  data[k][sec][i][field] = val;
  save();
}

function addRow(sec) {
  const k = curKey(); ensureMonth(k);
  data[k][sec].push({desc:'', amt:''});
  save(); renderRows(sec); recalc();
}

function delRow(sec, i) {
  const k = curKey();
  data[k][sec].splice(i, 1);
  save(); renderRows(sec); recalc();
}

function sumSec(sec) {
  const k = curKey(); ensureMonth(k);
  return data[k][sec].reduce((s,r) => s + (parseFloat(r.amt)||0), 0);
}

function recalc() {
  const k = curKey(); ensureMonth(k);
  const goalInp = document.getElementById('savingsGoal');
  if (goalInp) { data[k].savingsGoal = goalInp.value; save(); }

  SECTIONS.forEach(sec => {
    const t = sumSec(sec);
    const el = document.getElementById(sec + '-total');
    if (el) el.textContent = fmt(t);
  });

  const inc = sumSec('income'), exp = sumSec('expenses'), sav = sumSec('savings'), inv = sumSec('investments');
  document.getElementById('sumIncome').textContent = fmt(inc);
  document.getElementById('sumExpense').textContent = fmt(exp);
  document.getElementById('sumSaving').textContent = fmt(sav);
  document.getElementById('sumInvest').textContent = fmt(inv);
  const left = inc - exp - sav - inv;
  const leftEl = document.getElementById('sumLeft');
  leftEl.textContent = (left < 0 ? '-' : '') + fmt(left);
  leftEl.className = 'metric-value ' + (left >= 0 ? 'green' : 'red');

  if (inc > 0) {
    const pct = Math.min(Math.round(exp / inc * 100), 100);
    document.getElementById('expProgWrap').style.display = 'block';
    document.getElementById('expPct').textContent = pct + '%';
    document.getElementById('expBar').style.width = pct + '%';
  }

  const goal = parseFloat(data[k].savingsGoal) || 0;
  if (goal > 0) {
    const sp = Math.min(Math.round(sav / goal * 100), 100);
    document.getElementById('savProgWrap').style.display = 'block';
    document.getElementById('savPct').textContent = sp + '%';
    document.getElementById('savBar').style.width = sp + '%';
  }

  const insEl = document.getElementById('insight');
  if (inc > 0) {
    const savRate = Math.round((sav + inv) / inc * 100);
    insEl.style.display = 'flex';
    if (exp > inc) { insEl.className='insight bad'; insEl.innerHTML='⚠️ Your expenses exceed your income this month. Review your spending categories.'; }
    else if (savRate >= 20) { insEl.className='insight good'; insEl.innerHTML='✅ Excellent! You are saving or investing ' + savRate + '% of your income this month.'; }
    else if (savRate > 0) { insEl.className='insight'; insEl.innerHTML='💡 You are saving/investing ' + savRate + '% of income. Aim for 20% for long-term financial health.'; }
    else { insEl.className='insight'; insEl.innerHTML='💡 No savings or investments logged yet. Even a small regular amount makes a big difference over time.'; }
  } else { insEl.style.display='none'; }

  updateOvBars(inc, exp, sav, inv);
  updateChart();
}

function updateOvBars(inc, exp, sav, inv) {
  const max = Math.max(inc, exp, sav, inv, 1);
  const bars = [
    ['Income', inc, 'var(--green)'],
    ['Expenses', exp, 'var(--red)'],
    ['Savings', sav, 'var(--blue)'],
    ['Investments', inv, 'var(--purple)']
  ];
  document.getElementById('ovBars').innerHTML = bars.map(([label, val, color]) => `
    <div class="ov-bar-item">
      <div class="ov-bar-label"><span>${label}</span><span style="font-weight:700">${fmt(val)}</span></div>
      <div class="ov-bar-outer"><div class="ov-bar-inner" style="background:${color};width:${Math.round(val/max*100)}%"></div></div>
    </div>`).join('');
}

function get6Months() {
  const labels=[], incArr=[], expArr=[], savArr=[], invArr=[];
  for (let i=5; i>=0; i--) {
    let m=curMonth-i, y=curYear;
    if (m<0){m+=12;y--;} 
    const k=mKey(m,y);
    labels.push(MONTHS_SHORT[m]);
    if (data[k]) {
      incArr.push(data[k].income.reduce((s,r)=>s+(parseFloat(r.amt)||0),0));
      expArr.push(data[k].expenses.reduce((s,r)=>s+(parseFloat(r.amt)||0),0));
      savArr.push(data[k].savings.reduce((s,r)=>s+(parseFloat(r.amt)||0),0));
      invArr.push(data[k].investments.reduce((s,r)=>s+(parseFloat(r.amt)||0),0));
    } else { incArr.push(0);expArr.push(0);savArr.push(0);invArr.push(0); }
  }
  return {labels,incArr,expArr,savArr,invArr};
}

function updateChart() {
  const {labels,incArr,expArr,savArr,invArr} = get6Months();
  const ctx = document.getElementById('trendChart');
  if (!ctx) return;
  if (trendChart) {
    trendChart.data.labels = labels;
    trendChart.data.datasets[0].data = incArr;
    trendChart.data.datasets[1].data = expArr;
    trendChart.data.datasets[2].data = savArr;
    trendChart.data.datasets[3].data = invArr;
    trendChart.update();
    return;
  }
  trendChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {label:'Income', data:incArr, backgroundColor:'rgba(26,158,117,.75)', borderRadius:4},
        {label:'Expenses', data:expArr, backgroundColor:'rgba(224,74,73,.75)', borderRadius:4},
        {label:'Savings', data:savArr, backgroundColor:'rgba(47,125,214,.75)', borderRadius:4},
        {label:'Investments', data:invArr, backgroundColor:'rgba(108,95,212,.75)', borderRadius:4}
      ]
    },
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}},
      scales:{
        x:{grid:{display:false},ticks:{color:'#8a92a0',font:{size:12}}},
        y:{grid:{color:'rgba(0,0,0,.06)'},ticks:{color:'#8a92a0',font:{size:11},callback:v=>'£'+v.toLocaleString()}}
      }
    }
  });
}

function changeMonth(dir) {
  curMonth += dir;
  if (curMonth > 11) { curMonth=0; curYear++; }
  if (curMonth < 0)  { curMonth=11; curYear--; }
  renderAll();
}

function renderAll() {
  document.getElementById('monthLabel').textContent = MONTHS[curMonth] + ' ' + curYear;
  const k = curKey(); ensureMonth(k);
  SECTIONS.forEach(sec => renderRows(sec));
  const goalInp = document.getElementById('savingsGoal');
  if (goalInp) goalInp.value = data[k].savingsGoal || '';
  recalc();
}

function exportCSV() {
  const k = curKey(); ensureMonth(k);
  let csv = 'Category,Description,Amount (£)\n';
  SECTIONS.forEach(sec => {
    data[k][sec].forEach(r => {
      if (r.amt) csv += `"${sec}","${r.desc||''}",${parseFloat(r.amt)||0}\n`;
    });
  });
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `family-budget-${curYear}-${String(curMonth+1).padStart(2,'0')}.csv`;
  a.click();
}

renderAll();
