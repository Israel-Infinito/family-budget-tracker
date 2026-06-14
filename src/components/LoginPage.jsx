import { useState } from 'react'

function LoginPage({ onLogin, onDemoLogin }) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!form.email.trim() || !form.password.trim()) {
      setMessage('Please enter your email and password to continue.')
      return
    }

    if (!form.email.includes('@')) {
      setMessage('Please use a valid email address.')
      return
    }

    if (form.password.length < 6) {
      setMessage('Use at least 6 characters for your password.')
      return
    }

    setIsSubmitting(true)
    setMessage('')

    try {
      await onLogin({ email: form.email, password: form.password })
    } catch (error) {
      setMessage(error.message || 'Unable to sign in right now.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDemo = async () => {
    setIsSubmitting(true)
    setMessage('')

    try {
      await onDemoLogin()
    } catch (error) {
      setMessage(error.message || 'Unable to use the demo account right now.')
    } finally {
      setIsSubmitting(false)
    }
  }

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

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="you@example.com"
            />
          </label>

          <label>
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              placeholder="Enter your password"
            />
          </label>

          {message ? <p className="auth-message">{message}</p> : null}

          <button type="submit" className="auth-submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="auth-divider">
          <span>or</span>
        </div>

        <button type="button" className="auth-demo" onClick={handleDemo} disabled={isSubmitting}>
          Try demo family account
        </button>
      </div>
    </div>
  )
}

export default LoginPage
