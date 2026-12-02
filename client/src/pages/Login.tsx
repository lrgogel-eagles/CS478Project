import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth';

export default function Login() {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = tab === 'login' ? await api.login(email, password) : await api.signup(name, email, password);
      auth.login(data.token, data.user);
      navigate('/campaigns');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function switchTab(next: 'login' | 'signup') {
    setTab(next);
    setError('');
  }

  return (
    <div className="card shadow-sm mx-auto" style={{ maxWidth: 460 }}>
      <div className="card-body p-4">
        <h1 className="h3 text-center mb-4">Welcome to Campaign Keeper</h1>
        <div className="nav nav-tabs mb-4" role="tablist">
          <button role="tab" aria-selected={tab === 'login'} className={'nav-link ' + (tab === 'login' ? 'active' : '')} onClick={() => switchTab('login')}>
            Log in
          </button>
          <button role="tab" aria-selected={tab === 'signup'} className={'nav-link ' + (tab === 'signup' ? 'active' : '')} onClick={() => switchTab('signup')}>
            Sign up
          </button>
        </div>
        <form onSubmit={submit}>
          {tab === 'signup' && (
            <div className="mb-3">
              <label htmlFor="name" className="form-label">
                Name
              </label>
              <input id="name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="nickname" />
            </div>
          )}
          <div className="mb-3">
            <label htmlFor="email" className="form-label">
              Email
            </label>
            <input id="email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" />
          </div>
          <div className="mb-3">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <input
              id="password"
              type="password"
              minLength={6}
              maxLength={72}
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            />
          </div>
          {error && (
            <div role="alert" className="alert alert-danger">
              {error}
            </div>
          )}
          <button disabled={loading} className="btn btn-primary w-100" type="submit">
            {loading ? 'Please wait...' : tab === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
