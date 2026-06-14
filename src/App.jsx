import { useEffect, useMemo, useState } from 'react'

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const SECTIONS = ['income','expenses','savings','investments']
const STORAGE_KEY = 'familyBudgetReact'

function createMonthData() {
  return {
    income: [{ desc: 'Salary', amt: '' }, { desc: 'Partner salary', amt: '' }],
    expenses: [{ desc: 'Rent / Mortgage', amt: '' }, { desc: 'Groceries', amt: '' }, { desc: 'Utilities', amt: '' }, { desc: 'Transport', amt: '' }],
    savings: [{ desc: 'Emergency fund', amt: '' }],
    investments: [{ desc: 'Pension / ISA', amt: '' }],
    savingsGoal: '',
  }
}

function sumRows(rows) {
  return rows.reduce((total, row) => total + (parseFloat(row.amt) || 0), 0)
}

function readStoredData() {
  if (typeof window === 'undefined') return {}
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : {}
  } catch {
    return {}
  }
}

function App() {
  const today = new Date()
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [budgetData, setBudgetData] = useState(readStoredData)
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'
    return window.localStorage.getItem('budget-theme') || 'light'
  })
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authForm, setAuthForm] = useState({ email: '', password: '' })
  const [authMessage, setAuthMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(budgetData))
  }, [budgetData])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    window.localStorage.setItem('budget-theme', theme)
  }, [theme])

  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`
  const currentMonthData = budgetData[monthKey] || createMonthData()
  const monthLabel = `${MONTHS[viewMonth]} ${viewYear}`

  const totals = useMemo(() => {
    const income = sumRows(currentMonthData.income)
    const expenses = sumRows(currentMonthData.expenses)
    const savings = sumRows(currentMonthData.savings)
    const investments = sumRows(currentMonthData.investments)
    const leftOver = income - expenses - savings - investments

    return { income, expenses, savings, investments, leftOver }
  }, [currentMonthData])

  const expenseRatio = totals.income > 0 ? Math.min(Math.round((totals.expenses / totals.income) * 100), 100) : 0
  const savingsGoal = parseFloat(currentMonthData.savingsGoal) || 0
  const savingsProgress = savingsGoal > 0 ? Math.min(Math.round((totals.savings / savingsGoal) * 100), 100) : 0

  const insight = useMemo(() => {
    if (totals.income <= 0) return null

    const savingRate = Math.round((totals.savings + totals.investments) / totals.income * 100)

    if (totals.expenses > totals.income) {
      return { tone: 'bad', text: '⚠️ Expenses are above your income this month. Review the categories that are driving costs.' }
    }

    if (savingRate >= 20) {
      return { tone: 'good', text: `✅ Excellent! You are saving or investing ${savingRate}% of your income this month.` }
    }

    if (savingRate > 0) {
      return { tone: 'neutral', text: `💡 You are saving or investing ${savingRate}% of income. Aim for 20% for long-term stability.` }
    }

    return { tone: 'neutral', text: '💡 No savings or investments logged yet. Even small amounts grow over time.' }
  }, [totals])

  const trendData = useMemo(() => {
    const labels = []
    const income = []
    const expenses = []
    const savings = []
    const investments = []

    for (let offset = 5; offset >= 0; offset -= 1) {
      let month = viewMonth - offset
      let year = viewYear
      while (month < 0) {
        month += 12
        year -= 1
      }
      while (month > 11) {
        month -= 12
        year += 1
      }

      const key = `${year}-${String(month + 1).padStart(2, '0')}`
      const monthData = budgetData[key] || createMonthData()
      labels.push(MONTHS_SHORT[month])
      income.push(sumRows(monthData.income))
      expenses.push(sumRows(monthData.expenses))
      savings.push(sumRows(monthData.savings))
      investments.push(sumRows(monthData.investments))
    }

    return { labels, income, expenses, savings, investments }
  }, [budgetData, viewMonth, viewYear])

  const updateRow = (section, index, field, value) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = [...month[section]]
      rows[index] = { ...rows[index], [field]: value }
      next[monthKey] = { ...month, [section]: rows }
      return next
    })
  }

  const addRow = (section) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = [...month[section], { desc: '', amt: '' }]
      next[monthKey] = { ...month, [section]: rows }
      return next
    })
  }

  const deleteRow = (section, index) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = month[section].filter((_, rowIndex) => rowIndex !== index)
      next[monthKey] = { ...month, [section]: rows }
      return next
    })
  }

  const updateGoal = (value) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      next[monthKey] = { ...month, savingsGoal: value }
      return next
    })
  }

  const changeMonth = (direction) => {
    const nextMonth = viewMonth + direction
    const nextYear = viewMonth + direction > 11
      ? viewYear + 1
      : viewMonth + direction < 0
        ? viewYear - 1
        : viewYear

    setViewYear(nextYear)
    setViewMonth(
      nextMonth > 11
        ? 0
        : nextMonth < 0
          ? 11
          : nextMonth,
    )
  }

  const exportCsv = () => {
    let csv = 'Category,Description,Amount (£)\n'
    SECTIONS.forEach((section) => {
      currentMonthData[section].forEach((row) => {
        if (row.amt) {
          csv += `"${section}","${row.desc || ''}",${parseFloat(row.amt) || 0}\n`
        }
      })
    })

    const blob = new Blob([csv], { type: 'text/csv' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `family-budget-${viewYear}-${String(viewMonth + 1).padStart(2, '0')}.csv`
    link.click()
  }

  const handleLogin = (event) => {
    event.preventDefault()

    if (!authForm.email.trim() || !authForm.password.trim()) {
      setAuthMessage('Please enter your email and password to continue.')
      return
    }

    if (!authForm.email.includes('@')) {
      setAuthMessage('Please use a valid email address.')
      return
    }

    if (authForm.password.length < 6) {
      setAuthMessage('Use at least 6 characters for your password.')
      return
    }

    setIsSubmitting(true)
    setAuthMessage('')

    window.setTimeout(() => {
      setIsAuthenticated(true)
      setIsSubmitting(false)
    }, 700)
  }

  const handleDemoLogin = () => {
    setAuthForm({ email: 'family@budget.app', password: 'family123' })
    setIsSubmitting(true)
    setAuthMessage('')

    window.setTimeout(() => {
      setIsAuthenticated(true)
      setIsSubmitting(false)
    }, 700)
  }

  const handleLogout = () => {
    setIsAuthenticated(false)
    setAuthForm({ email: '', password: '' })
    setAuthMessage('')
    setIsSubmitting(false)
  }

  if (!isAuthenticated) {
    return (
      <div className="auth-page">
        <div className="auth-background" aria-hidden="true">
          <div className="orb orb-one" />
          <div className="orb orb-two" />
          <div className="orb orb-three" />
        </div>

        <div className="auth-card">
          <div className="auth-badge">Secure family access</div>
          <div className="auth-card__header">
            <div className="auth-icon">💰</div>
            <div>
              <h1>Welcome back</h1>
              <p>Keep your family budget simple, shared, and beautifully organised.</p>
            </div>
          </div>

          <form className="auth-form" onSubmit={handleLogin}>
            <label>
              <span>Email</span>
              <input
                type="email"
                value={authForm.email}
                onChange={(event) => setAuthForm((current) => ({ ...current, email: event.target.value }))}
                placeholder="you@example.com"
              />
            </label>

            <label>
              <span>Password</span>
              <input
                type="password"
                value={authForm.password}
                onChange={(event) => setAuthForm((current) => ({ ...current, password: event.target.value }))}
                placeholder="Enter your password"
              />
            </label>

            {authMessage ? <p className="auth-message">{authMessage}</p> : null}

            <button type="submit" className="auth-submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button type="button" className="auth-demo" onClick={handleDemoLogin} disabled={isSubmitting}>
            Try demo family account
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="logo">💰 Family Budget Tracker</div>
        <div className="header-actions">
          <div className="month-nav">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">←</button>
            <div className="month-label">{monthLabel}</div>
            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">→</button>
          </div>
          <button type="button" className="theme-toggle" onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}>
            {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
          </button>
          <button type="button" className="auth-toggle" onClick={handleLogout}>Sign out</button>
          <button type="button" className="export-btn" onClick={exportCsv}>Export CSV</button>
        </div>
      </header>

      <main className="main-content">
        <section className="summary-grid">
          <article className="metric-card">
            <div className="metric-label">Total Income</div>
            <div className="metric-value green">£{totals.income.toFixed(2)}</div>
          </article>
          <article className="metric-card">
            <div className="metric-label">Total Spent</div>
            <div className="metric-value red">£{totals.expenses.toFixed(2)}</div>
          </article>
          <article className="metric-card">
            <div className="metric-label">Total Saved</div>
            <div className="metric-value blue">£{totals.savings.toFixed(2)}</div>
          </article>
          <article className="metric-card">
            <div className="metric-label">TotalInvested</div>
            <div className="metric-value purple">£{totals.investments.toFixed(2)}</div>
          </article>
          <article className="metric-card">
            <div className="metric-label">Total Remaining</div>
            <div className={`metric-value ${totals.leftOver >= 0 ? 'green' : 'red'}`}>£{Math.abs(totals.leftOver).toFixed(2)}</div>
          </article>
        </section>

        {insight ? <div className={`insight ${insight.tone}`}>{insight.text}</div> : null}

        <section className="layout-grid">
          <section className="card">
            <div className="card-header">
              <div className="card-title"><span className="dot dot-green" /> <span className="section-label sl-green">Income</span> Money coming in</div>
              <button type="button" className="add-btn" onClick={() => addRow('income')}>+ Add</button>
            </div>
            <div className="card-body">
              {currentMonthData.income.map((row, index) => (
                <div className="row" key={`income-${index}`}>
                  <input value={row.desc || ''} placeholder="Description" onChange={(event) => updateRow('income', index, 'desc', event.target.value)} />
                  <input type="number" min="0" step="0.01" value={row.amt || ''} placeholder="Amount (£)" onChange={(event) => updateRow('income', index, 'amt', event.target.value)} />
                  <button type="button" className="del" onClick={() => deleteRow('income', index)} aria-label="Remove row">×</button>
                </div>
              ))}
            </div>
            <div className="card-footer">
              <span className="total-label">Monthly total</span>
              <span className="total-value green">£{totals.income.toFixed(2)}</span>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title"><span className="dot dot-red" /> <span className="section-label sl-red">Expenses</span> Money going out</div>
              <button type="button" className="add-btn" onClick={() => addRow('expenses')}>+ Add</button>
            </div>
            <div className="card-body">
              {currentMonthData.expenses.map((row, index) => (
                <div className="row" key={`expenses-${index}`}>
                  <input value={row.desc || ''} placeholder="Description" onChange={(event) => updateRow('expenses', index, 'desc', event.target.value)} />
                  <input type="number" min="0" step="0.01" value={row.amt || ''} placeholder="Amount (£)" onChange={(event) => updateRow('expenses', index, 'amt', event.target.value)} />
                  <button type="button" className="del" onClick={() => deleteRow('expenses', index)} aria-label="Remove row">×</button>
                </div>
              ))}
            </div>
            <div className="card-footer">
              <span className="total-label">Monthly total</span>
              <span className="total-value red">£{totals.expenses.toFixed(2)}</span>
            </div>
            <div className="progress-wrap">
              <div className="prog-label"><span>% of income spent</span><span>{expenseRatio}%</span></div>
              <div className="prog-bar"><div className="prog-inner red" style={{ width: `${expenseRatio}%` }} /></div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title"><span className="dot dot-blue" /> <span className="section-label sl-blue">Savings</span> Money set aside</div>
              <button type="button" className="add-btn" onClick={() => addRow('savings')}>+ Add</button>
            </div>
            <div className="card-body">
              <label className="goal-row">
                🎯 Monthly savings goal (£):
                <input type="number" min="0" value={currentMonthData.savingsGoal || ''} placeholder="e.g. 500" onChange={(event) => updateGoal(event.target.value)} />
              </label>
              {currentMonthData.savings.map((row, index) => (
                <div className="row" key={`savings-${index}`}>
                  <input value={row.desc || ''} placeholder="Description" onChange={(event) => updateRow('savings', index, 'desc', event.target.value)} />
                  <input type="number" min="0" step="0.01" value={row.amt || ''} placeholder="Amount (£)" onChange={(event) => updateRow('savings', index, 'amt', event.target.value)} />
                  <button type="button" className="del" onClick={() => deleteRow('savings', index)} aria-label="Remove row">×</button>
                </div>
              ))}
            </div>
            <div className="card-footer">
              <span className="total-label">Monthly total</span>
              <span className="total-value blue">£{totals.savings.toFixed(2)}</span>
            </div>
            <div className="progress-wrap">
              <div className="prog-label"><span>Savings goal progress</span><span>{savingsProgress}%</span></div>
              <div className="prog-bar"><div className="prog-inner blue" style={{ width: `${savingsProgress}%` }} /></div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-title"><span className="dot dot-purple" /> <span className="section-label sl-purple">Investments</span> Long-term wealth</div>
              <button type="button" className="add-btn" onClick={() => addRow('investments')}>+ Add</button>
            </div>
            <div className="card-body">
              {currentMonthData.investments.map((row, index) => (
                <div className="row" key={`investments-${index}`}>
                  <input value={row.desc || ''} placeholder="Description" onChange={(event) => updateRow('investments', index, 'desc', event.target.value)} />
                  <input type="number" min="0" step="0.01" value={row.amt || ''} placeholder="Amount (£)" onChange={(event) => updateRow('investments', index, 'amt', event.target.value)} />
                  <button type="button" className="del" onClick={() => deleteRow('investments', index)} aria-label="Remove row">×</button>
                </div>
              ))}
            </div>
            <div className="card-footer">
              <span className="total-label">Monthly total</span>
              <span className="total-value purple">£{totals.investments.toFixed(2)}</span>
            </div>
          </section>

          <section className="card overview-card">
            <div className="card-header">
              <div className="card-title">📊 Monthly overview & 6-month trend</div>
            </div>
            <div className="card-body">
              <div className="overview-bars">
                {[
                  { label: 'Income', value: totals.income, color: 'green' },
                  { label: 'Expenses', value: totals.expenses, color: 'red' },
                  { label: 'Savings', value: totals.savings, color: 'blue' },
                  { label: 'Investments', value: totals.investments, color: 'purple' },
                ].map((item) => (
                  <div key={item.label} className="overview-bar-item">
                    <div className="overview-bar-label">
                      <span>{item.label}</span>
                      <span>£{item.value.toFixed(2)}</span>
                    </div>
                    <div className="overview-bar-outer">
                      <div className={`overview-bar-inner ${item.color}`} style={{ width: `${Math.max(4, (item.value / Math.max(...Object.values(totals).slice(0, 4), 1)) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="chart-legend">
                <span><i className="legend green" /> Income</span>
                <span><i className="legend red" /> Expenses</span>
                <span><i className="legend blue" /> Savings</span>
                <span><i className="legend purple" /> Investments</span>
              </div>

              <div className="chart-wrap" role="img" aria-label="Six month trend chart">
                {trendData.labels.map((label, index) => {
                  const max = Math.max(...trendData.income.concat(trendData.expenses, trendData.savings, trendData.investments), 1)
                  return (
                    <div key={label} className="bar-group">
                      <div className="bar-stack">
                        <div className="bar green" style={{ height: `${(trendData.income[index] / max) * 100}%` }} />
                        <div className="bar red" style={{ height: `${(trendData.expenses[index] / max) * 100}%` }} />
                        <div className="bar blue" style={{ height: `${(trendData.savings[index] / max) * 100}%` }} />
                        <div className="bar purple" style={{ height: `${(trendData.investments[index] / max) * 100}%` }} />
                      </div>
                      <span>{label}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        </section>
      </main>

      <footer className="footer">Family Budget Tracker — All data is saved in your browser.</footer>
    </div>
  )
}

export default App
