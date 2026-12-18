// Two-level pathfinder over Backpunk v2 map data:
// 1) Room-graph A* across passages (preferring normal openings).
// 2) Lazily cached 20 cm per-room A* around obstacles and active items,
//    matching scripts/verify.js walkability guarantees.

const SCALE = 5 // 20 cm cells (5 cells per meter)
const MARGIN = 0.24 // obstacle clearance in meters (verify.js guarantees 0.26m)

// extraSolids(roomId): more boxes {x, z, w, d} that block walking (buildings); call invalidateRoom after a change.
export function createNavigator(world, isItemSolid = () => true, extraSolids = () => []) {
  const { rooms, passages, obstacles, items } = world
  const adj = rooms.map(() => [])
  const roomObstacles = rooms.map(() => [])
  const roomItems = rooms.map(() => [])

  for (const p of passages) {
    const a = rooms[p.a], b = rooms[p.b]
    const cost = Math.hypot(a.x + a.w / 2 - p.x, a.z + a.d / 2 - p.z) +
      Math.hypot(b.x + b.w / 2 - p.x, b.z + b.d / 2 - p.z)
    adj[p.a].push({ to: p.b, passage: p, cost, crawl: p.kind === 'crawl' })
    adj[p.b].push({ to: p.a, passage: p, cost, crawl: p.kind === 'crawl' })
  }
  for (const o of obstacles) roomObstacles[o.room].push(o)
  items.forEach((item, index) => roomItems[item.room].push({ item, index }))

  // Spatial bucket index (16m cells) for fast O(1) roomAt lookups on large maps.
  const BUCKET = 16
  const roomBuckets = new Map()
  for (const r of rooms) {
    const x0 = Math.floor(r.x / BUCKET), x1 = Math.floor((r.x + r.w) / BUCKET)
    const z0 = Math.floor(r.z / BUCKET), z1 = Math.floor((r.z + r.d) / BUCKET)
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        const k = bx + ',' + bz
        let list = roomBuckets.get(k)
        if (!list) roomBuckets.set(k, list = [])
        list.push(r)
      }
    }
  }

  const gridCache = new Map()

  function invalidateRoom(roomId) {
    gridCache.delete(roomId)
  }

  function roomAt(x, z) {
    const list = roomBuckets.get(Math.floor(x / BUCKET) + ',' + Math.floor(z / BUCKET))
    if (list) {
      for (const r of list) {
        if (x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) return r.id
      }
    }
    let best = 0, bestDist = Infinity
    for (const r of rooms) {
      const cx = Math.max(r.x, Math.min(r.x + r.w, x))
      const cz = Math.max(r.z, Math.min(r.z + r.d, z))
      const d = Math.hypot(x - cx, z - cz)
      if (d < bestDist) { bestDist = d; best = r.id }
    }
    return best
  }

  function roomsNear(x, z, radius) {
    const seen = new Set()
    const out = []
    const x0 = Math.floor((x - radius) / BUCKET), x1 = Math.floor((x + radius) / BUCKET)
    const z0 = Math.floor((z - radius) / BUCKET), z1 = Math.floor((z + radius) / BUCKET)
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        const list = roomBuckets.get(bx + ',' + bz)
        if (!list) continue
        for (const r of list) if (!seen.has(r.id)) { seen.add(r.id); out.push(r) }
      }
    }
    return out
  }

  function buildRoomGrid(roomId) {
    let cached = gridCache.get(roomId)
    if (cached) return cached
    const r = rooms[roomId]
    const w = Math.round(r.w * SCALE) + 1
    const d = Math.round(r.d * SCALE) + 1
    const grid = new Uint8Array(w * d)

    // Keep perimeter walls clear (1 cell inside boundary)
    for (let x = 0; x < w; x++) {
      grid[x] = 1
      grid[(d - 1) * w + x] = 1
    }
    for (let z = 0; z < d; z++) {
      grid[z * w] = 1
      grid[z * w + (w - 1)] = 1
    }

    const markSolid = (obj) => {
      const loX = Math.max(1, Math.ceil((obj.x - r.x - obj.w / 2 - MARGIN) * SCALE))
      const hiX = Math.min(w - 2, Math.floor((obj.x - r.x + obj.w / 2 + MARGIN) * SCALE))
      const loZ = Math.max(1, Math.ceil((obj.z - r.z - obj.d / 2 - MARGIN) * SCALE))
      const hiZ = Math.min(d - 2, Math.floor((obj.z - r.z + obj.d / 2 + MARGIN) * SCALE))
      for (let gz = loZ; gz <= hiZ; gz++) {
        grid.fill(1, gz * w + loX, gz * w + hiX + 1)
      }
    }

    for (const o of roomObstacles[roomId]) markSolid(o)
    for (const { item, index } of roomItems[roomId]) {
      if (isItemSolid(index)) markSolid(item)
    }
    for (const box of extraSolids(roomId)) markSolid(box)

    cached = { r, w, d, grid }
    gridCache.set(roomId, cached)
    return cached
  }

  function clampCell(meta, x, z) {
    const gx = Math.max(1, Math.min(meta.w - 2, Math.round((x - meta.r.x) * SCALE)))
    const gz = Math.max(1, Math.min(meta.d - 2, Math.round((z - meta.r.z) * SCALE)))
    return [gx, gz]
  }

  function nearestWalkable(meta, x, z) {
    const [sx, sz] = clampCell(meta, x, z)
    if (!meta.grid[sz * meta.w + sx]) return [sx, sz]
    for (let rad = 1; rad <= 16; rad++) {
      let best = null, bestD = Infinity
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) !== rad && Math.abs(dz) !== rad) continue
          const nx = sx + dx, nz = sz + dz
          if (nx < 1 || nx >= meta.w - 1 || nz < 1 || nz >= meta.d - 1) continue
          if (meta.grid[nz * meta.w + nx]) continue
          const dist = dx * dx + dz * dz
          if (dist < bestD) { bestD = dist; best = [nx, nz] }
        }
      }
      if (best) return best
    }
    return [sx, sz]
  }

  function hasLineOfSight(meta, ax, az, bx, bz) {
    const steps = Math.max(Math.abs(bx - ax), Math.abs(bz - az))
    if (steps === 0) return true
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      const gx = Math.round(ax + (bx - ax) * t)
      const gz = Math.round(az + (bz - az) * t)
      if (meta.grid[gz * meta.w + gx]) return false
    }
    return true
  }

  function roomPath(roomId, sx, sz, gx, gz) {
    const meta = buildRoomGrid(roomId)
    const [x0, z0] = nearestWalkable(meta, sx, sz)
    const [x1, z1] = nearestWalkable(meta, gx, gz)
    const { r, w, d, grid } = meta

    if (x0 === x1 && z0 === z1) {
      return [{ x: r.x + x1 / SCALE, z: r.z + z1 / SCALE, room: roomId }]
    }
    if (hasLineOfSight(meta, x0, z0, x1, z1)) {
      return [{ x: r.x + x1 / SCALE, z: r.z + z1 / SCALE, room: roomId }]
    }

    const total = w * d
    const startIdx = z0 * w + x0
    const goalIdx = z1 * w + x1
    const gScore = new Float32Array(total).fill(Infinity)
    const parent = new Int32Array(total).fill(-1)
    const closed = new Uint8Array(total)

    // Simple binary min-heap for fast A*
    const heapIdx = []
    const heapF = []
    const push = (idx, f) => {
      let i = heapIdx.length
      heapIdx.push(idx)
      heapF.push(f)
      while (i > 0) {
        const p = (i - 1) >> 1
        if (heapF[p] <= f) break
        heapIdx[i] = heapIdx[p]; heapF[i] = heapF[p]
        i = p
      }
      heapIdx[i] = idx; heapF[i] = f
    }
    const pop = () => {
      const top = heapIdx[0]
      const lastI = heapIdx.pop()
      const lastF = heapF.pop()
      if (heapIdx.length > 0) {
        let i = 0
        const n = heapIdx.length
        while (true) {
          let l = (i << 1) + 1, rIdx = l + 1, small = i
          if (l < n && heapF[l] < lastF) small = l
          if (rIdx < n && heapF[rIdx] < (small === i ? lastF : heapF[l])) small = rIdx
          if (small === i) break
          heapIdx[i] = heapIdx[small]; heapF[i] = heapF[small]
          i = small
        }
        heapIdx[i] = lastI; heapF[i] = lastF
      }
      return top
    }

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ]

    gScore[startIdx] = 0
    push(startIdx, Math.hypot(x1 - x0, z1 - z0))

    let found = false
    while (heapIdx.length > 0) {
      const cur = pop()
      if (closed[cur]) continue
      if (cur === goalIdx) { found = true; break }
      closed[cur] = 1
      const cx = cur % w
      const cz = (cur - cx) / w
      const curG = gScore[cur]

      for (const [dx, dz, stepCost] of dirs) {
        const nx = cx + dx, nz = cz + dz
        if (nx < 1 || nx >= w - 1 || nz < 1 || nz >= d - 1) continue
        const ni = nz * w + nx
        if (closed[ni] || grid[ni]) continue
        // Avoid diagonal corner cutting through blocked orthogonal neighbors
        if (dx && dz && (grid[cz * w + nx] || grid[nz * w + cx])) continue
        const ng = curG + stepCost
        if (ng < gScore[ni]) {
          gScore[ni] = ng
          parent[ni] = cur
          push(ni, ng + Math.hypot(x1 - nx, z1 - nz))
        }
      }
    }

    if (!found) {
      return [{ x: r.x + x1 / SCALE, z: r.z + z1 / SCALE, room: roomId }]
    }

    // Reconstruct cell sequence
    const cells = []
    let cur = goalIdx
    while (cur !== -1) {
      cells.push([cur % w, Math.floor(cur / w)])
      if (cur === startIdx) break
      cur = parent[cur]
    }
    cells.reverse()

    // String-pull / line-of-sight smoothing
    const smooth = []
    let anchor = 0
    while (anchor < cells.length - 1) {
      let far = anchor + 1
      for (let probe = cells.length - 1; probe > anchor + 1; probe--) {
        if (hasLineOfSight(meta, cells[anchor][0], cells[anchor][1], cells[probe][0], cells[probe][1])) {
          far = probe
          break
        }
      }
      smooth.push({
        x: r.x + cells[far][0] / SCALE,
        z: r.z + cells[far][1] / SCALE,
        room: roomId
      })
      anchor = far
    }
    return smooth
  }

  function roomGraphRoute(startRoom, goalRoom, allowCrawl = false) {
    if (startRoom === goalRoom) return []
    const goal = rooms[goalRoom]
    const goalX = goal.x + goal.w / 2, goalZ = goal.z + goal.d / 2

    const g = new Float64Array(rooms.length).fill(Infinity)
    const prevRoom = new Int32Array(rooms.length).fill(-1)
    const prevPassage = new Array(rooms.length).fill(null)
    const visited = new Uint8Array(rooms.length)

    g[startRoom] = 0
    const open = [startRoom]

    while (open.length > 0) {
      let bestI = 0, bestF = Infinity
      for (let i = 0; i < open.length; i++) {
        const id = open[i]
        const rm = rooms[id]
        const f = g[id] + Math.hypot(rm.x + rm.w / 2 - goalX, rm.z + rm.d / 2 - goalZ)
        if (f < bestF) { bestF = f; bestI = i }
      }
      const cur = open.splice(bestI, 1)[0]
      if (visited[cur]) continue
      if (cur === goalRoom) break
      visited[cur] = 1

      for (const edge of adj[cur]) {
        if (edge.crawl && !allowCrawl) continue
        if (visited[edge.to]) continue
        const ng = g[cur] + edge.cost * (edge.crawl ? 1.8 : 1)
        if (ng < g[edge.to]) {
          g[edge.to] = ng
          prevRoom[edge.to] = cur
          prevPassage[edge.to] = edge.passage
          open.push(edge.to)
        }
      }
    }

    if (prevRoom[goalRoom] === -1) return null
    const chain = []
    let cur = goalRoom
    while (cur !== startRoom) {
      chain.push({ room: cur, passage: prevPassage[cur], from: prevRoom[cur] })
      cur = prevRoom[cur]
    }
    chain.reverse()
    return chain
  }

  function passageEntryPoint(roomId, p) {
    const r = rooms[roomId]
    const inset = 0.55
    if (p.axis === 'x') {
      const z = p.z <= r.z + 0.01 ? r.z + inset : r.z + r.d - inset
      return { x: p.x, z }
    }
    const x = p.x <= r.x + 0.01 ? r.x + inset : r.x + r.w - inset
    return { x, z: p.z }
  }

  function findPath(sx, sz, gx, gz, opts = {}) {
    const startRoom = opts.startRoom ?? roomAt(sx, sz)
    const goalRoom = opts.goalRoom ?? roomAt(gx, gz)

    if (startRoom === goalRoom) {
      return roomPath(startRoom, sx, sz, gx, gz)
    }

    const chain = roomGraphRoute(startRoom, goalRoom, false) || roomGraphRoute(startRoom, goalRoom, true)
    if (!chain) return null

    const points = []
    let curX = sx, curZ = sz, curRoom = startRoom

    for (const step of chain) {
      const p = step.passage
      const exitPt = passageEntryPoint(curRoom, p)
      const leg = roomPath(curRoom, curX, curZ, exitPt.x, exitPt.z)
      points.push(...leg)
      // Step directly through doorway center into next room
      const enterPt = passageEntryPoint(step.room, p)
      points.push({ x: p.x, z: p.z, room: step.room })
      points.push({ x: enterPt.x, z: enterPt.z, room: step.room })
      curX = enterPt.x
      curZ = enterPt.z
      curRoom = step.room
    }

    const finalLeg = roomPath(goalRoom, curX, curZ, gx, gz)
    points.push(...finalLeg)
    return points
  }

  function isWalkable(x, z, roomId = roomAt(x, z)) {
    const meta = buildRoomGrid(roomId)
    const r = meta.r
    if (x < r.x + 0.35 || x > r.x + r.w - 0.35 || z < r.z + 0.35 || z > r.z + r.d - 0.35) return false
    const [gx, gz] = clampCell(meta, x, z)
    return meta.grid[gz * meta.w + gx] === 0
  }

  function roomDistance(roomA, roomB) {
    if (roomA === roomB) return 0
    const chain = roomGraphRoute(roomA, roomB, false)
    if (!chain) return Infinity
    let total = 0
    let cur = rooms[roomA]
    for (const step of chain) {
      const next = rooms[step.room]
      total += Math.hypot(cur.x + cur.w / 2 - step.passage.x, cur.z + cur.d / 2 - step.passage.z) +
        Math.hypot(next.x + next.w / 2 - step.passage.x, next.z + next.d / 2 - step.passage.z)
      cur = next
    }
    return total
  }

  function allRoomDistances(roomA) {
    const dist = new Float64Array(rooms.length).fill(Infinity)
    dist[roomA] = 0
    const heapId = [roomA], heapD = [0]
    const push = (id, d) => {
      let i = heapId.length
      heapId.push(id); heapD.push(d)
      while (i > 0) {
        const p = (i - 1) >> 1
        if (heapD[p] <= d) break
        heapId[i] = heapId[p]; heapD[i] = heapD[p]; i = p
      }
      heapId[i] = id; heapD[i] = d
    }
    const pop = () => {
      const top = heapId[0], lastId = heapId.pop(), lastD = heapD.pop()
      if (heapId.length) {
        let i = 0, n = heapId.length
        while (true) {
          let l = (i << 1) + 1, r = l + 1, s = i
          if (l < n && heapD[l] < lastD) s = l
          if (r < n && heapD[r] < (s === i ? lastD : heapD[l])) s = r
          if (s === i) break
          heapId[i] = heapId[s]; heapD[i] = heapD[s]; i = s
        }
        heapId[i] = lastId; heapD[i] = lastD
      }
      return top
    }
    const done = new Uint8Array(rooms.length)
    while (heapId.length) {
      const cur = pop()
      if (done[cur]) continue
      done[cur] = 1
      for (const edge of adj[cur]) {
        if (edge.crawl || done[edge.to]) continue
        const nd = dist[cur] + edge.cost
        if (nd < dist[edge.to]) { dist[edge.to] = nd; push(edge.to, nd) }
      }
    }
    return dist
  }

  return {
    roomAt,
    roomsNear,
    findPath,
    isWalkable,
    invalidateRoom,
    roomDistance,
    allRoomDistances
  }
}
