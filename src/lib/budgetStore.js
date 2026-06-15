import { supabase } from './supabase'

function normaliseMonthData(data) {
  if (!data) return null

  return {
    ...data,
    income: Array.isArray(data.income) ? data.income : [],
    expenses: Array.isArray(data.expenses) ? data.expenses : [],
    savings: Array.isArray(data.savings) ? data.savings : [],
    investments: Array.isArray(data.investments) ? data.investments : [],
    savingsGoal: data.savingsGoal ?? '',
  }
}

export async function loadBudgetDataForUser() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return {}

  const { data, error } = await supabase
    .from('budgets')
    .select('month_key, data')
    .eq('user_id', user.id)

  if (error) {
    throw error
  }

  return (data || []).reduce((accumulator, item) => {
    accumulator[item.month_key] = normaliseMonthData(item.data)
    return accumulator
  }, {})
}

export async function saveBudgetDataForUser(monthKey, payload) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { error } = await supabase.from('budgets').upsert({
    user_id: user.id,
    month_key: monthKey,
    data: payload,
    updated_at: new Date().toISOString(),
  }, {
    onConflict: 'user_id,month_key',
  })

  if (error) {
    throw error
  }

  return true
}
