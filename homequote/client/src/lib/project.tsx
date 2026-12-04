import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import type { Project } from '@/types'

const STORAGE_KEY = 'hq.currentProject'

interface ProjectApi {
  projects: Project[]
  loading: boolean
  current: Project | null
  currentId: string
  setCurrentId: (id: string) => void
  refresh: () => Promise<void>
}

const ProjectContext = createContext<ProjectApi | null>(null)

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { user, tenant, can } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(false)
  const [currentId, setCurrentIdState] = useState<string>(() => localStorage.getItem(STORAGE_KEY) || '')

  const setCurrentId = useCallback((id: string) => {
    setCurrentIdState(id)
    if (id) localStorage.setItem(STORAGE_KEY, id)
    else localStorage.removeItem(STORAGE_KEY)
  }, [])

  const refresh = useCallback(async () => {
    if (!user || !tenant || !can('site', 'ro')) {
      setProjects([])
      return
    }
    setLoading(true)
    try {
      const res = await api.get<{ items: Project[] }>('/api/projects')
      setProjects(res.items)
      setCurrentIdState((prev) => {
        if (prev && res.items.some((p) => p.id === prev)) return prev
        const next = res.items[0]?.id || ''
        if (next) localStorage.setItem(STORAGE_KEY, next)
        else localStorage.removeItem(STORAGE_KEY)
        return next
      })
    } catch {
      setProjects([])
    } finally {
      setLoading(false)
    }
  }, [user, tenant, can])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const current = useMemo(() => projects.find((p) => p.id === currentId) || null, [projects, currentId])

  const value = useMemo<ProjectApi>(
    () => ({ projects, loading, current, currentId, setCurrentId, refresh }),
    [projects, loading, current, currentId, setCurrentId, refresh],
  )

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProjects(): ProjectApi {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProjects 必须在 ProjectProvider 内使用')
  return ctx
}
