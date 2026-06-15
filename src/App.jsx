import { useEffect, useMemo, useState } from 'react'
import LoginPage from './components/LoginPage'
import { loadBudgetDataForUser, saveBudgetDataForUser } from './lib/budgetStore'
import { getSupabaseConfig, supabase } from './lib/supabase'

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
  const [userProfile, setUserProfile] = useState(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isSupabaseReady, setIsSupabaseReady] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(budgetData))
  }, [budgetData])

  useEffect(() => {
    const syncRemoteData = async () => {
      if (!isAuthenticated || !isSupabaseReady) return

      try {
        setIsSyncing(true)
        const remoteData = await loadBudgetDataForUser()
        if (Object.keys(remoteData).length > 0) {
          setBudgetData((prev) => ({ ...prev, ...remoteData }))
        }
      } catch (error) {
        setStatusMessage(error.message || 'Unable to sync with Supabase right now.')
      } finally {
        setIsSyncing(false)
      }
    }

    syncRemoteData()
  }, [isAuthenticated, isSupabaseReady])

  useEffect(() => {
    const { isConfigured } = getSupabaseConfig()
    setIsSupabaseReady(isConfigured)

    if (!isConfigured) {
      setStatusMessage('Supabase is not configured yet. The app will continue using local browser storage until you add your project credentials.')
      return
    }

    const loadSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        setUserProfile({
          name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Family User',
          email: session.user.email || 'family@budget.app',
        })
        setIsAuthenticated(true)
      }
    }

    loadSession()
  }, [])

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

  const persistBudgetData = async (nextBudgetData) => {
    if (!isAuthenticated || !isSupabaseReady) return

    try {
      setIsSyncing(true)
      await saveBudgetDataForUser(monthKey, nextBudgetData[monthKey] || createMonthData())
    } catch (error) {
      setStatusMessage(error.message || 'Unable to save to Supabase right now.')
    } finally {
      setIsSyncing(false)
    }
  }

  const updateRow = (section, index, field, value) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = [...month[section]]
      rows[index] = { ...rows[index], [field]: value }
      next[monthKey] = { ...month, [section]: rows }
      void persistBudgetData(next)
      return next
    })
  }

  const addRow = (section) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = [...month[section], { desc: '', amt: '' }]
      next[monthKey] = { ...month, [section]: rows }
      void persistBudgetData(next)
      return next
    })
  }

  const deleteRow = (section, index) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      const rows = month[section].filter((_, rowIndex) => rowIndex !== index)
      next[monthKey] = { ...month, [section]: rows }
      void persistBudgetData(next)
      return next
    })
  }

  const updateGoal = (value) => {
    setBudgetData((prev) => {
      const next = { ...prev }
      const month = next[monthKey] || createMonthData()
      next[monthKey] = { ...month, savingsGoal: value }
      void persistBudgetData(next)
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

  const handleLogin = async (credentials) => {
    if (!isSupabaseReady) {
      await new Promise((resolve) => window.setTimeout(resolve, 700))
      const emailName = credentials?.email?.split('@')[0] || 'Family User'
      setUserProfile({
        name: emailName.replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        email: credentials?.email || 'family@budget.app',
      })
      setIsAuthenticated(true)
      setIsMenuOpen(false)
      return
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    })

    if (error) {
      throw new Error(error.message)
    }

    const user = data?.user
    setUserProfile({
      name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Family User',
      email: user?.email || credentials.email,
    })
    setIsAuthenticated(true)
    setIsMenuOpen(false)
  }

  const handleDemoLogin = async () => {
    if (!isSupabaseReady) {
      await new Promise((resolve) => window.setTimeout(resolve, 700))
      setUserProfile({
        name: 'Family Demo',
        email: 'family@budget.app',
      })
      setIsAuthenticated(true)
      setIsMenuOpen(false)
      return
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: 'family@budget.app',
      password: 'family123',
    })

    if (error) {
      throw new Error(error.message)
    }

    const user = data?.user
    setUserProfile({
      name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Family Demo',
      email: user?.email || 'family@budget.app',
    })
    setIsAuthenticated(true)
    setIsMenuOpen(false)
  }

  const handleLogout = async () => {
    if (isSupabaseReady) {
      await supabase.auth.signOut()
    }

    setIsAuthenticated(false)
    setUserProfile(null)
    setIsMenuOpen(false)
  }

  if (!isAuthenticated) {
    return (
      <>
        {statusMessage ? <div className="supabase-status">{statusMessage}</div> : null}
        <LoginPage onLogin={handleLogin} onDemoLogin={handleDemoLogin} />
      </>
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
          <div className="user-menu-wrap">
            <button type="button" className="user-menu-toggle" onClick={() => setIsMenuOpen((current) => !current)} aria-expanded={isMenuOpen} aria-label="Open account menu">
              <span className="user-avatar">{(userProfile?.name || 'U').charAt(0).toUpperCase()}</span>
            </button>
            {isMenuOpen ? (
              <div className="user-menu">
                <div className="user-menu__profile">
                  <div className="user-menu__avatar">{(userProfile?.name || 'U').charAt(0).toUpperCase()}</div>
                  <div>
                    <strong>{userProfile?.name || 'Family User'}</strong>
                    <span>{userProfile?.email || 'family@budget.app'}</span>
                  </div>
                </div>
                <button type="button" className="user-menu__logout" onClick={handleLogout}>Log out</button>
              </div>
            ) : null}
          </div>
          <button type="button" className="export-btn" onClick={exportCsv}>Export CSV</button>
        </div>
      </header>

      <main className="main-content">
        {statusMessage ? <div className="supabase-status">{statusMessage}</div> : null}
        {isSyncing ? <div className="sync-pill">Syncing…</div> : null}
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
