// Connect notifications on every page (docs/canvas.md "Remote agents"): the server socket `/ws` tells pages
// that may approve about each pending request; one at a time, top-right.
import { useEffect, useState } from 'react'
import { ACCESS_CHANGED_EVENT, connectServer, useAccess, type AccessRequestView } from '../access'
import { useRowTouches } from '../rowTouch'
import { RequestCard } from './RequestCard'
import '../access.css'

/** Pending requests, kept live from the server socket (also used by the agents page). */
export function usePendingRequests(enabled: boolean): AccessRequestView[] {
  const [requests, setRequests] = useState<AccessRequestView[]>([])
  useEffect(() => {
    if (!enabled) return
    const changed = () => window.dispatchEvent(new Event(ACCESS_CHANGED_EVENT))
    return connectServer((m) => {
      if (m.type === 'access-request') setRequests((rs) => [m.request, ...rs.filter((r) => r.id !== m.request.id)])
      else if (m.type === 'access-resolved') setRequests((rs) => rs.filter((r) => r.id !== m.id))
      else if (m.type === 'access-changed') changed()
    }, changed)
  }, [enabled])
  return requests
}

/** On every page, also where it shows nothing (`hidden`: the agents page lists the requests itself). */
export function AccessCenter({ hidden }: { hidden?: boolean }) {
  useRowTouches() // for the whole page, so only here
  const me = useAccess()
  const requests = usePendingRequests(me.canApprove && !hidden)
  const [later, setLater] = useState<Set<string>>(new Set())
  const [held, setHeld] = useState<string | null>(null)
  const [, redraw] = useState(0)
  // a request for manage rights is only for pages that manage
  const shown = requests.filter((r) => !later.has(r.id) && (r.via !== 'manage' || me.canManage))
  const live = shown.filter((r) => Date.parse(r.expiresAt) > Date.now())
  // the latest, but not in place of one that is being answered
  const current = live.find((r) => r.id === held) ?? live[0] ?? shown[0]
  const until = live.length ? Date.parse(current.expiresAt) : 0
  useEffect(() => {
    if (!until) return
    const t = setTimeout(() => redraw((n) => n + 1), until - Date.now() + 50) // the canvas does not say that one expired
    return () => clearTimeout(t)
  }, [until])
  if (hidden || !me.canApprove || !current) return null
  const hold = () => setHeld(current.id)
  return (
    <div className="access-stack" aria-label="Connect requests" onPointerDownCapture={hold} onFocusCapture={hold}>
      <RequestCard key={current.id} request={current} oneClick={me.oneClick} more={live.filter((r) => r !== current).length} onLater={() => setLater((s) => new Set(s).add(current.id))} />
    </div>
  )
}
