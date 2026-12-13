import { useCallback, useEffect, useState } from 'react'
import api from './services/api'
import ai from './services/ai'
import './App.css'

const STATUS_OPTIONS = [
  'OPEN',
  'INVESTIGATING',
  'RESOLVED',
  'IGNORED',
]

function formatDateTime(dateString) {
  if (!dateString) return '—'

  const date = new Date(dateString)

  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatLabel(value) {
  if (!value) return 'Unknown'

  return String(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function getIncidentService(incident) {
  return (
    incident.serviceName ||
    (incident.serviceId
      ? `Service #${incident.serviceId}`
      : incident.source || 'Unassigned')
  )
}

function getIncidentReference(id) {
  return `INC-${String(id).padStart(3, '0')}`
}

function StatCard({ title, value, note, color }) {
  return (
    <div className="stat-card">
      <p>{title}</p>
      <h2 className={color}>{value}</h2>
      <span className="stat-note">{note}</span>
    </div>
  )
}

function LoadingMessage() {
  return (
    <div className="dashboard-message" role="status">
      Loading data from SentinelOps backend...
    </div>
  )
}

function ErrorMessage({ message, onRetry }) {
  return (
    <div className="dashboard-error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button className="view-button" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  )
}

function EmptyMessage({ children }) {
  return <div className="dashboard-message">{children}</div>
}

function IncidentTable({ incidents, search, onStatusChange, updatingId }) {
  const filteredIncidents = incidents.filter((incident) => {
    const searchableText = [
      incident.id,
      incident.title,
      incident.description,
      incident.severity,
      incident.status,
      incident.source,
      getIncidentService(incident),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return searchableText.includes(search.toLowerCase())
  })

  if (filteredIncidents.length === 0) {
    return <EmptyMessage>No incidents match your search.</EmptyMessage>
  }

  return (
    <div className="table-container">
      <table>
        <thead>
          <tr>
            <th>Incident ID</th>
            <th>Incident / Service</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Created</th>
            <th>Update Status</th>
          </tr>
        </thead>

        <tbody>
          {filteredIncidents.map((incident) => (
            <tr key={incident.id}>
              <td>{getIncidentReference(incident.id)}</td>

              <td>
                <strong>{incident.title || getIncidentService(incident)}</strong>
                <div className="table-subtext">
                  {getIncidentService(incident)}
                </div>
              </td>

              <td>
                <span
                  className={`badge ${String(
                    incident.severity || 'unknown',
                  ).toLowerCase()}`}
                >
                  {formatLabel(incident.severity)}
                </span>
              </td>

              <td>
                <span
                  className={`badge status-${String(
                    incident.status || 'unknown',
                  ).toLowerCase()}`}
                >
                  {formatLabel(incident.status)}
                </span>
              </td>

              <td>{formatDateTime(incident.createdAt)}</td>

              <td>
                <select
                  className="status-select"
                  aria-label={`Update status for incident ${incident.id}`}
                  value={incident.status || 'OPEN'}
                  disabled={updatingId === incident.id}
                  onChange={(event) =>
                    onStatusChange(incident.id, event.target.value)
                  }
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {formatLabel(status)}
                    </option>
                  ))}
                </select>

                {updatingId === incident.id && (
                  <small className="table-subtext">Updating...</small>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AnalyzePage({ services, onIncidentCreated }) {
  const [serviceId, setServiceId] = useState('')
  const [errorRate, setErrorRate] = useState('0.15')
  const [logsText, setLogsText] = useState(
    'Database connection pool exhausted\\nNetwork timeout calling payment service\\nHTTP 504 gateway timeout',
  )
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const analyze = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    setResult(null)
    try {
      const selected = services.find((service) => String(service.id) === serviceId)
      const response = await ai.post('/api/v1/analyze', {
        service_id: selected?.name || 'unassigned-service',
        error_rate: Number(errorRate),
        logs: logsText.split(/\r?\n/).map((message) => message.trim()).filter(Boolean).map((message) => ({ message })),
      })
      setResult(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not reach the AI analysis service. Start the Python API on port 8001.')
    } finally {
      setBusy(false)
    }
  }

  const createIncident = async () => {
    if (!result) return
    setSaving(true)
    setError('')
    try {
      const selected = services.find((service) => String(service.id) === serviceId)
      const title = `${result.incident_type.replaceAll('_', ' ')} - ${selected?.name || result.service_id}`
      const created = await api.post('/incidents', {
        title: title.slice(0, 160),
        description: result.diagnosis.slice(0, 2000),
        severity: result.severity,
        source: 'SentinelOps AI',
        evidence: JSON.stringify(result.evidence).slice(0, 3000),
        serviceId: selected ? Number(selected.id) : null,
      })
      await api.post(`/incidents/${created.data.id}/analysis`, {
        analysis: `${result.summary}\n${result.diagnosis}\nConfidence: ${result.confidence}`,
        recommendation: result.recommendations.join('\n').slice(0, 3000),
      })
      setMessage(`Incident #${created.data.id} saved successfully.`)
      onIncidentCreated()
    } catch (err) {
      setError(err.response?.data?.detail || err.response?.data?.message || 'Analysis completed, but the incident could not be saved. Check the backend API.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-section">
      <header className="topbar">
        <div><h1>AI Incident Analysis</h1><p>Submit application logs to identify signals and get evidence-based troubleshooting steps.</p></div>
      </header>
      <form className="analyzer-form" onSubmit={analyze}>
        <label>Monitored service
          <select value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            <option value="">Unassigned / sample service</option>
            {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
          </select>
        </label>
        <label>Error rate (0 to 1)
          <input type="number" min="0" max="1" step="0.01" value={errorRate} onChange={(e) => setErrorRate(e.target.value)} />
        </label>
        <label className="logs-label">Log messages (one per line)
          <textarea rows="8" value={logsText} onChange={(e) => setLogsText(e.target.value)} placeholder="Paste application error logs here..." />
        </label>
        <button className="view-button" type="submit" disabled={busy || !logsText.trim()}>{busy ? 'Analyzing...' : 'Analyze logs'}</button>
      </form>
      {error && <ErrorMessage message={error} />}
      {message && <div className="analysis-success" role="status">{message}</div>}
      {result && (
        <div className="analysis-result">
          <div className="analysis-heading">
            <div><span className={`badge ${result.severity.toLowerCase()}`}>{result.severity}</span><h2>{result.incident_type.replaceAll('_', ' ')}</h2></div>
            <span className="confidence">Confidence: {result.confidence}</span>
          </div>
          <p>{result.summary}</p>
          <h3>Probable diagnosis</h3><p>{result.diagnosis}</p>
          <h3>Detected signals</h3>
          <div className="signal-grid">
            {Object.entries(result.category_counts).filter(([, count]) => count > 0).map(([category, count]) => <div className="signal-card" key={category}><strong>{category}</strong><span>{count} matches</span></div>)}
            {!Object.values(result.category_counts).some((count) => count > 0) && <p>No known signatures found.</p>}
          </div>
          <h3>Evidence from supplied logs</h3>
          {Object.entries(result.evidence).map(([category, entries]) => <div className="evidence-block" key={category}><strong>{category}</strong>{entries.map((entry, index) => <code key={index}>{entry}</code>)}</div>)}
          <h3>Recommended investigation steps</h3>
          <ol>{result.recommendations.map((item, index) => <li key={index}>{item}</li>)}</ol>
          {result.knowledge_base_matches.length > 0 && <><h3>Knowledge base references</h3>{result.knowledge_base_matches.map((doc) => <details key={doc.title}><summary>{doc.title}</summary><pre>{doc.content}</pre></details>)}</>}
          <p className="analysis-limit">{result.limitations}</p>
          <button className="view-button" onClick={createIncident} disabled={saving}>{saving ? 'Saving incident...' : 'Save as incident'}</button>
        </div>
      )}
    </section>
  )
}


function App() {
  const [activePage, setActivePage] = useState('Dashboard')
  const [search, setSearch] = useState('')

  const [incidents, setIncidents] = useState([])
  const [services, setServices] = useState([])
  const [summary, setSummary] = useState(null)

  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [updatingId, setUpdatingId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setPageError('')

    try {
      const results = await Promise.allSettled([
        api.get('/incidents'),
        api.get('/services'),
        api.get('/dashboard/summary'),
      ])

      const failedRequests = results
        .map((result, index) => ({
          result,
          name: ['incidents', 'services', 'dashboard summary'][index],
        }))
        .filter(({ result }) => result.status === 'rejected')

      if (failedRequests.length === results.length) {
        throw new Error(
          'Unable to connect to the backend. Check that Spring Boot is running on port 8080.',
        )
      }

      const [incidentResult, serviceResult, summaryResult] = results

      if (incidentResult.status === 'fulfilled') {
        const data = incidentResult.value.data
        setIncidents(Array.isArray(data) ? data : [])
      } else {
        console.error('Could not load incidents:', incidentResult.reason)
        setPageError('Incidents could not be loaded.')
      }

      if (serviceResult.status === 'fulfilled') {
        const data = serviceResult.value.data
        setServices(Array.isArray(data) ? data : [])
      } else {
        console.error('Could not load services:', serviceResult.reason)
        setPageError((previous) =>
          previous
            ? `${previous} Services could not be loaded.`
            : 'Services could not be loaded.',
        )
      }

      if (summaryResult.status === 'fulfilled') {
        setSummary(summaryResult.value.data)
      } else {
        console.error(
          'Could not load dashboard summary:',
          summaryResult.reason,
        )
      }

      setLastUpdated(new Date())
    } catch (error) {
      console.error('Dashboard loading error:', error)

      setPageError(
        error.message ||
          'Unable to load dashboard data. Check the backend connection.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const handleStatusChange = async (incidentId, newStatus) => {
    const previousIncidents = incidents

    setUpdatingId(incidentId)
    setActionError('')

    // Update the visible row immediately.
    setIncidents((current) =>
      current.map((incident) =>
        incident.id === incidentId
          ? { ...incident, status: newStatus }
          : incident,
      ),
    )

    try {
      await api.patch(`/incidents/${incidentId}/status`, {
        status: newStatus,
      })

      // Refresh data so the summary and incident list remain consistent.
      await loadDashboard()
    } catch (error) {
      console.error('Incident status update failed:', error)

      setIncidents(previousIncidents)

      setActionError(
        error.response?.data?.message ||
          'Could not update incident status. Please try again.',
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const totalServices = services.length

  const healthyServices = services.filter(
    (service) =>
      String(service.healthStatus || '').toUpperCase() === 'UP',
  ).length

  const activeIncidents =
    summary?.openIncidents != null &&
    summary?.investigatingIncidents != null
      ? summary.openIncidents + summary.investigatingIncidents
      : incidents.filter((incident) =>
          ['OPEN', 'INVESTIGATING'].includes(
            String(incident.status).toUpperCase(),
          ),
        ).length

  const resolvedIncidents =
    summary?.resolvedIncidents ??
    incidents.filter(
      (incident) =>
        String(incident.status).toUpperCase() === 'RESOLVED',
    ).length

  const criticalIncidents =
    summary?.criticalSeverityIncidents ??
    incidents.filter(
      (incident) =>
        String(incident.severity).toUpperCase() === 'CRITICAL',
    ).length

  const recentIncidents = [...incidents]
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    )
    .slice(0, 5)

  const resolvedHistory = [...incidents]
    .filter(
      (incident) =>
        String(incident.status).toUpperCase() === 'RESOLVED',
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt || 0).getTime() -
        new Date(a.updatedAt || a.createdAt || 0).getTime(),
    )

  const aiInsights = incidents.filter(
    (incident) =>
      incident.aiAnalysis || incident.recommendation,
  )

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>SentinelOps</h2>

        <p className="menu-title">MAIN MENU</p>

        {['Dashboard', 'Services', 'Incidents', 'AI Analysis', 'Monitoring', 'Recovery History'].map(
          (page) => (
            <button
              key={page}
              className={`menu-item ${
                activePage === page ? 'active' : ''
              }`}
              onClick={() => setActivePage(page)}
            >
              {page}
            </button>
          ),
        )}

        <div className="sidebar-bottom">
          System Monitoring
          <span>● {loading ? 'Connecting...' : 'API Connected'}</span>
        </div>
      </aside>

      <main className="main-content">
        {pageError && (
          <ErrorMessage
            message={pageError}
            onRetry={loadDashboard}
          />
        )}

        {actionError && (
          <ErrorMessage message={actionError} />
        )}

        {activePage === 'Dashboard' && (
          <>
            <header className="topbar">
              <div>
                <h1>Dashboard Overview</h1>
                <p>Monitor your services and incidents</p>
              </div>

              <div className="user-profile">
                <div className="avatar">H</div>
                <span>Admin</span>
              </div>
            </header>

            <section className="welcome">
              <h2>Welcome to SentinelOps 👋</h2>
              <p>
                Monitor service health, investigate incidents,
                and track recovery outcomes.
              </p>

              {lastUpdated && (
                <small>
                  Last updated: {lastUpdated.toLocaleTimeString()}
                </small>
              )}
            </section>

            {loading && incidents.length === 0 && services.length === 0 ? (
              <LoadingMessage />
            ) : (
              <section className="stats">
                <StatCard
                  title="Total Services"
                  value={totalServices}
                  note="Registered monitored services"
                />

                <StatCard
                  title="Healthy Services"
                  value={healthyServices}
                  note="Services currently UP"
                  color="green"
                />

                <StatCard
                  title="Active Incidents"
                  value={activeIncidents}
                  note="Open or investigating"
                  color="red"
                />

                <StatCard
                  title="Resolved Incidents"
                  value={resolvedIncidents}
                  note="Total incidents resolved"
                  color="blue"
                />
              </section>
            )}

            <section className="incident-section">
              <div className="section-header">
                <div>
                  <h2>Recent Incidents</h2>
                  <p>Latest incidents recorded by the backend</p>
                </div>

                <div className="incident-actions">
                  <input
                    type="text"
                    placeholder="Search incidents..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="search-input"
                  />

                  <button
                    className="view-button"
                    onClick={() => setActivePage('Incidents')}
                  >
                    View All
                  </button>
                </div>
              </div>

              {loading && incidents.length === 0 ? (
                <LoadingMessage />
              ) : (
                <IncidentTable
                  incidents={recentIncidents}
                  search={search}
                  onStatusChange={handleStatusChange}
                  updatingId={updatingId}
                />
              )}
            </section>

            <section className="ai-section">
              <h2>AI Incident Insights</h2>

              {aiInsights.length === 0 ? (
                <EmptyMessage>
                  No AI analysis is available yet. Insights will appear
                  when the backend stores an incident analysis or
                  recommendation.
                </EmptyMessage>
              ) : (
                aiInsights.slice(0, 3).map((incident) => (
                  <div className="ai-card" key={incident.id}>
                    <h3>
                      {incident.title || getIncidentService(incident)}
                    </h3>

                    {incident.aiAnalysis && (
                      <>
                        <span className="ai-label">AI Analysis</span>
                        <p>{incident.aiAnalysis}</p>
                      </>
                    )}

                    {incident.recommendation && (
                      <>
                        <span className="ai-label">
                          Recommendation
                        </span>
                        <p>{incident.recommendation}</p>
                      </>
                    )}
                  </div>
                ))
              )}
            </section>
          </>
        )}

        {activePage === 'Services' && (
          <section className="page-section">
            <header className="topbar">
              <div>
                <h1>Services</h1>
                <p>Monitor registered application services</p>
              </div>

              <button className="view-button" onClick={loadDashboard}>
                Refresh
              </button>
            </header>

            {loading && services.length === 0 ? (
              <LoadingMessage />
            ) : services.length === 0 ? (
              <EmptyMessage>
                No monitored services found. Register a service through
                the backend first.
              </EmptyMessage>
            ) : (
              <div className="service-grid">
                {services.map((service) => (
                  <div className="service-card" key={service.id}>
                    <h3>{service.name}</h3>

                    <p>{service.description || 'No description provided.'}</p>

                    <span
                      className={`badge status-${String(
                        service.healthStatus || 'UNKNOWN',
                      ).toLowerCase()}`}
                    >
                      {formatLabel(service.healthStatus)}
                    </span>

                    <p className="table-subtext">
                      Service ID: {service.id}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activePage === 'Incidents' && (
          <section className="page-section">
            <header className="topbar">
              <div>
                <h1>Incidents</h1>
                <p>Investigate incidents and update their statuses</p>
              </div>

              <button className="view-button" onClick={loadDashboard}>
                Refresh
              </button>
            </header>

            <div className="incident-section">
              <div className="section-header">
                <div>
                  <h2>All Incidents</h2>
                  <p>{incidents.length} incident records loaded</p>
                </div>

                <input
                  type="text"
                  placeholder="Search incidents..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="search-input"
                />
              </div>

              {loading && incidents.length === 0 ? (
                <LoadingMessage />
              ) : (
                <IncidentTable
                  incidents={incidents}
                  search={search}
                  onStatusChange={handleStatusChange}
                  updatingId={updatingId}
                />
              )}
            </div>
          </section>
        )}


        {activePage === 'AI Analysis' && (
          <AnalyzePage services={services} onIncidentCreated={loadDashboard} />
        )}

        {activePage === 'Monitoring' && (
          <section className="page-section">
            <header className="topbar">
              <div>
                <h1>Monitoring</h1>
                <p>Prometheus collects backend metrics; Grafana displays dashboards.</p>
              </div>
            </header>
            <div className="service-grid monitoring-links">
              <a className="service-card monitoring-link" href="http://localhost:9090" target="_blank" rel="noreferrer">
                <h3>Prometheus</h3>
                <p>Inspect scrape targets, metrics and alert rules.</p>
                <strong>Open Prometheus ↗</strong>
              </a>
              <a className="service-card monitoring-link" href="http://localhost:3000" target="_blank" rel="noreferrer">
                <h3>Grafana</h3>
                <p>Open the monitoring dashboard. Default local login: admin / admin.</p>
                <strong>Open Grafana ↗</strong>
              </a>
            </div>
            <p className="analysis-limit">Monitoring is configured for local development. Prometheus scrapes Spring Boot Actuator at localhost:8080. Alert rules are evaluated in Prometheus; external notifications are not configured.</p>
          </section>
        )}

        {activePage === 'Recovery History' && (
          <section className="page-section">
            <header className="topbar">
              <div>
                <h1>Recovery History</h1>
                <p>Review incidents marked as resolved</p>
              </div>

              <button className="view-button" onClick={loadDashboard}>
                Refresh
              </button>
            </header>

            {resolvedHistory.length === 0 ? (
              <EmptyMessage>
                No resolved incidents are available yet.
              </EmptyMessage>
            ) : (
              <div className="recovery-list">
                {resolvedHistory.map((incident) => (
                  <div className="recovery-card" key={incident.id}>
                    <div>
                      <h3>
                        {incident.title || getIncidentService(incident)}
                      </h3>

                      <p>{getIncidentReference(incident.id)}</p>
                      <p>{getIncidentService(incident)}</p>
                      <p>
                        Last updated:{' '}
                        {formatDateTime(
                          incident.updatedAt || incident.createdAt,
                        )}
                      </p>
                    </div>

                    <span className="badge status-resolved">
                      Resolved
                    </span>

                    <p className="table-subtext">
                      Incident status is resolved. No separate recovery
                      execution result is currently provided by the API.
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

export default App