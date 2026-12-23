// One connect request: "<name> wants to connect". A page on this machine allows with one click; any other
// signed-in page types the pairing code the requester shows (docs/canvas.md "Remote agents").
import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { accessApi, shortUa, useAccess, VIA_TEXT, type AccessRequestView } from '../access'
import { ignoreSecondTap } from '../secondTap'
import { CODE_MISSING, codeComplete, ReachChoice, useBackToButton, useReachChoice } from './ReachChoice'

/** ms after it appeared: a press now may be the second tap on the card that was there before. */
const DOUBLE_TAP = 800

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

const left = (until: string, now: number) => {
  const s = Math.max(0, Math.round((Date.parse(until) - now) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

interface RequestCardProps {
  request: AccessRequestView
  oneClick: boolean
  /** how many others wait behind this one */
  more?: number
  onDone?: (status: string) => void
  onLater?: () => void
}

export function RequestCard({ request, oneClick, more, onDone, onLater }: RequestCardProps) {
  const now = useNow()
  const uid = useId()
  const readOnly = useAccess().grant?.scope === 'read' // it cannot give more than it has
  const [scope, setScope] = useState<'read' | 'write'>(request.scope)
  const [code, setCode] = useState('')
  const [manage, setManage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sending = useRef(false)
  const appeared = useRef(Infinity)
  useEffect(() => void (appeared.current = performance.now()), [])
  const tooEarly = () => performance.now() - appeared.current < DOUBLE_TAP
  const codeInput = useRef<HTMLInputElement>(null)
  const button = useBackToButton(busy)
  const reach = useReachChoice('Allow', () => setError(null))
  const expired = Date.parse(request.expiresAt) <= now
  const needCode = !oneClick
  const limits = request.via !== 'manage' // the right to manage has none

  const decide = async (allow: boolean) => {
    if (sending.current || expired || tooEarly()) return
    if (allow) {
      const missing = limits ? reach.missing() : null
      if (missing) return setError(missing)
      if (needCode && !codeComplete(code)) {
        ignoreSecondTap()
        flushSync(() => setError(CODE_MISSING)) // before the keyboard comes: the page is moved for what is there then
        return codeInput.current!.focus() // not focusField: this part of the card does not scroll, Safari has to move the page
      }
    }
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      const r = await accessApi.decide(request.id, allow ? { allow, scope: readOnly ? 'read' : scope, ...(limits ? reach.reach() : {}), ...(needCode ? { code } : {}), ...(oneClick && request.via === 'browser' && manage ? { manage: true } : {}) } : { allow })
      onDone?.(r.status)
    } catch (e) {
      if (!allow || !(await reach.refused(e as Error))) setError((e as Error).message)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const ua = shortUa(request.userAgent)
  const given = limits && reach.text && (manage ? 'all boards' : reach.text)
  return (
    <section className="access-card" role="alertdialog" aria-labelledby={`${uid}-t`} aria-describedby={`${uid}-d`}>
      <h3 id={`${uid}-t`} className="access-card-title">
        {request.via === 'manage' ? `${request.name} asks to manage agents` : `${request.name} wants to connect`}
      </h3>
      <div className="access-card-body">
        <p id={`${uid}-d`} className="access-card-meta">
          {VIA_TEXT[request.via]}
          {request.redirectHost ? <> · returns to <span className="mono">{request.redirectHost}</span></> : null}
          {request.ip ? <> · from <span className="mono">{request.ip}</span></> : null}
          {ua ? <> · {ua}</> : null}
          <br />
          {expired ? 'expired' : <>expires in <span className="mono">{left(request.expiresAt, now)}</span></>}
          {more ? ` · ${more} more waiting` : null}
        </p>
        {limits ? (
          <>
            <label className="access-field">
              <span>Access</span>
              <select value={readOnly ? 'read' : scope} onChange={(e) => setScope(e.target.value as 'read' | 'write')} disabled={busy}>
                {!readOnly && <option value="write">Read and draw</option>}
                <option value="read">Read only</option>
              </select>
            </label>
            <ReachChoice choice={reach} busy={busy} manages={manage} />
          </>
        ) : (
          <p className="access-card-meta">Allowing lets this browser make, change and revoke tokens for every board, like a page on the canvas machine.</p>
        )}
        {oneClick && request.via === 'browser' && (
          <label className="access-check">
            <input type="checkbox" checked={manage} disabled={busy} onChange={(e) => (setManage(e.target.checked), setError(null))} /> may also manage agents and tokens, and so reach every board
          </label>
        )}
      </div>
      {/* always in view, whatever is scrolled above it: the code is the one field that opens a phone's keyboard here */}
      <div className="access-card-foot">
        {needCode && (
          <label className="access-field access-card-code">
            <span>Code it shows</span>
            <input
              ref={codeInput}
              type="text"
              className="code-input mono"
              value={code}
              onChange={(e) => (setCode(e.target.value.toUpperCase()), setError(null))}
              placeholder="ABCD-EFGH"
              maxLength={11}
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              aria-label={`Pairing code shown by ${request.name}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void decide(true)
              }}
            />
          </label>
        )}
        {error && (
          <p className="access-error" role="alert">
            {error}
          </p>
        )}
        <div className="access-card-actions">
          <button type="button" className="primary small" disabled={busy || expired} onClick={() => void decide(true)} ref={button}>
            Allow{given && ` for ${given}`}
          </button>
          <button type="button" className="small" disabled={busy || expired} onClick={() => void decide(false)}>
            Deny
          </button>
          {onLater && (
            <button type="button" className="ghost small" onClick={() => tooEarly() || onLater()}>
              Later
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
