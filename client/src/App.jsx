import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import ToastProvider from "./components/ToastProvider";
import AuthProvider from "./components/AuthProvider";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicOnlyRoute from "./components/PublicOnlyRoute";
import WorkspaceLayout from "./components/WorkspaceLayout";
import ReviewPage from "./pages/ReviewPage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import ProjectsPage from "./pages/ProjectsPage";
import NewAnalysisPage from "./pages/NewAnalysisPage";
import WorkspacePage from "./pages/WorkspacePage";
import AssistantPage from "./pages/AssistantPage";
import ReadinessPage from "./pages/ReadinessPage";
import SettingsPage from "./pages/SettingsPage";
import { useTheme } from "./hooks/useTheme";
import { useAuth } from "./hooks/auth-context";
import { useToast } from "./hooks/toast-context";
import {
  createProject,
  deleteProject,
  fetchProjects,
  importProjects,
  updateProject,
} from "./api";
import {
  KEYS,
  clearLegacyLocalProjects,
  getLegacyDismissedKey,
  getLegacyLocalProjects,
  getUserActiveKey,
  load,
  remove,
  save,
} from "./lib/storage";
import "./App.css";
import "./theme.css";

function buildSessionPayload(requestText, { analysis, meta }, customTitle = "") {
  return {
    title: customTitle || undefined,
    requestText,
    analysis,
    meta,
    brief: analysis.project_brief,
    checklist: analysis.checklist.map((text, i) => ({ id: `k${i}`, text, done: false })),
    answeredQuestions: [],
  };
}

function WorkspaceRoutes({ user, logout, updateProfile, theme, toggleTheme }) {
  const toast = useToast();
  const navigate = useNavigate();
  const userId = user?.id || null;

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(Boolean(userId));
  const [activeSession, setActiveSession] = useState(null);
  const [legacyProjects, setLegacyProjects] = useState(() => {
    if (!userId) return [];
    const dismissed = load(getLegacyDismissedKey(userId), false);
    return dismissed ? [] : getLegacyLocalProjects();
  });
  const [importingLegacy, setImportingLegacy] = useState(false);

  const pendingPatchesRef = useRef(new Map()); // id -> { timer, patch }

  const clearPendingPatches = useCallback(() => {
    for (const entry of pendingPatchesRef.current.values()) {
      clearTimeout(entry.timer);
    }
    pendingPatchesRef.current.clear();
  }, []);

  // Sync voice language preference when user logs in
  useEffect(() => {
    if (user?.voiceLang) {
      save(KEYS.lang, user.voiceLang);
    }
  }, [user?.voiceLang]);

  // Load authenticated user's projects from backend (never trust global localStorage)
  useEffect(() => {
    if (!userId) return undefined;

    let cancelled = false;
    fetchProjects()
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.projects) ? data.projects : [];
        setProjects(list);
        const preferredId = load(getUserActiveKey(userId), null);
        const found = (preferredId && list.find((p) => p.id === preferredId)) || list[0] || null;
        setActiveSession(found);
      })
      .catch((err) => {
        if (cancelled || err.status === 401) return;
        toast(err.message || "Could not load your projects", "error");
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, toast]);

  useEffect(() => () => clearPendingPatches(), [clearPendingPatches]);

  const handleSelectProject = useCallback(
    (project) => {
      setActiveSession(project);
      if (userId && project?.id) {
        save(getUserActiveKey(userId), project.id);
      }
    },
    [userId]
  );

  const handleCreated = useCallback(
    async (requestText, data, customTitle) => {
      const payload = buildSessionPayload(requestText, data, customTitle);
      const { project: created } = await createProject(payload);
      setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setActiveSession(created);
      if (userId) save(getUserActiveKey(userId), created.id);
      return created;
    },
    [userId]
  );

  const handleUpdateProject = useCallback(
    (id, patch) => {
      const now = Date.now();
      setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)));
      setActiveSession((prev) => (prev && prev.id === id ? { ...prev, ...patch, updatedAt: now } : prev));

      const existing = pendingPatchesRef.current.get(id);
      if (existing) clearTimeout(existing.timer);
      const mergedPatch = { ...(existing?.patch || {}), ...patch };

      const timer = setTimeout(async () => {
        pendingPatchesRef.current.delete(id);
        try {
          await updateProject(id, mergedPatch);
        } catch (err) {
          if (err.status !== 401) {
            toast(err.message || "Could not save project changes", "error");
          }
        }
      }, 400);

      pendingPatchesRef.current.set(id, { timer, patch: mergedPatch });
    },
    [toast]
  );

  const handleRenameProject = useCallback(async (id, newTitle) => {
    const existing = pendingPatchesRef.current.get(id);
    if (existing) {
      clearTimeout(existing.timer);
      pendingPatchesRef.current.delete(id);
    }
    const { project: updated } = await updateProject(id, {
      ...(existing?.patch || {}),
      title: newTitle,
    });
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    setActiveSession((prev) => (prev && prev.id === id ? updated : prev));
  }, []);

  const handleDeleteProject = useCallback(
    async (id) => {
      const existing = pendingPatchesRef.current.get(id);
      if (existing) {
        clearTimeout(existing.timer);
        pendingPatchesRef.current.delete(id);
      }
      await deleteProject(id);
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== id);
        setActiveSession((curr) => {
          if (!curr || curr.id !== id) return curr;
          const fallback = remaining[0] || null;
          if (userId) {
            if (fallback) save(getUserActiveKey(userId), fallback.id);
            else remove(getUserActiveKey(userId));
          }
          return fallback;
        });
        return remaining;
      });
    },
    [userId]
  );

  const handleClearAllProjects = useCallback(async () => {
    clearPendingPatches();
    await Promise.all(projects.map((p) => deleteProject(p.id)));
    setProjects([]);
    setActiveSession(null);
    if (userId) remove(getUserActiveKey(userId));
  }, [clearPendingPatches, projects, userId]);

  const handleImportLegacy = useCallback(async () => {
    if (!legacyProjects.length || importingLegacy) return;
    setImportingLegacy(true);
    try {
      const data = await importProjects(legacyProjects);
      const list = Array.isArray(data.projects) ? data.projects : [];
      setProjects(list);
      if (!activeSession && list[0]) {
        setActiveSession(list[0]);
        if (userId) save(getUserActiveKey(userId), list[0].id);
      }
      clearLegacyLocalProjects();
      setLegacyProjects([]);
      toast(
        data.importedCount > 0
          ? `Imported ${data.importedCount} project${data.importedCount === 1 ? "" : "s"} into your account`
          : "Local projects synced with your account"
      );
    } catch (err) {
      toast(err.message || "Could not import local projects", "error");
    } finally {
      setImportingLegacy(false);
    }
  }, [legacyProjects, importingLegacy, activeSession, userId, toast]);

  const handleDismissLegacy = useCallback(() => {
    if (userId) save(getLegacyDismissedKey(userId), true);
    setLegacyProjects([]);
  }, [userId]);

  const handleLogout = useCallback(async () => {
    clearPendingPatches();
    await logout();
    toast("Signed out");
    navigate("/login", { replace: true });
  }, [clearPendingPatches, logout, toast, navigate]);

  const withProtectedShell = (node) => (
    <ProtectedRoute>
      <WorkspaceLayout
        theme={theme}
        onToggleTheme={toggleTheme}
        activeSession={activeSession}
        user={user}
        projects={projects}
        onLogout={handleLogout}
      >
        {node}
      </WorkspaceLayout>
    </ProtectedRoute>
  );

  return (
    <Routes>
      <Route
        path="/"
        element={
          <LandingPage
            theme={theme}
            onToggleTheme={toggleTheme}
            projectCount={projects.length}
            user={user}
          />
        }
      />
      <Route path="/review" element={<ReviewPage />} />
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage theme={theme} onToggleTheme={toggleTheme} />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnlyRoute>
            <RegisterPage theme={theme} onToggleTheme={toggleTheme} />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/dashboard"
        element={withProtectedShell(
          <DashboardPage
            projects={projects}
            projectsLoading={projectsLoading}
            onOpenProject={handleSelectProject}
            profile={user}
            legacyCount={legacyProjects.length}
            importingLegacy={importingLegacy}
            onImportLegacy={handleImportLegacy}
            onDismissLegacy={handleDismissLegacy}
          />
        )}
      />
      <Route
        path="/projects"
        element={withProtectedShell(
          <ProjectsPage
            projects={projects}
            projectsLoading={projectsLoading}
            onOpenProject={handleSelectProject}
            onRenameProject={handleRenameProject}
            onDeleteProject={handleDeleteProject}
            legacyCount={legacyProjects.length}
            importingLegacy={importingLegacy}
            onImportLegacy={handleImportLegacy}
            onDismissLegacy={handleDismissLegacy}
          />
        )}
      />
      <Route
        path="/new"
        element={withProtectedShell(<NewAnalysisPage onCreated={handleCreated} />)}
      />
      <Route
        path="/workspace"
        element={withProtectedShell(
          <WorkspacePage
            projects={projects}
            activeSession={activeSession}
            onSelectProject={handleSelectProject}
            onUpdateProject={handleUpdateProject}
          />
        )}
      />
      <Route
        path="/workspace/:id"
        element={withProtectedShell(
          <WorkspacePage
            projects={projects}
            activeSession={activeSession}
            onSelectProject={handleSelectProject}
            onUpdateProject={handleUpdateProject}
          />
        )}
      />
      <Route
        path="/brief"
        element={withProtectedShell(
          <WorkspacePage
            projects={projects}
            activeSession={activeSession}
            onSelectProject={handleSelectProject}
            onUpdateProject={handleUpdateProject}
            forcedTab="brief"
          />
        )}
      />
      <Route
        path="/assistant"
        element={withProtectedShell(
          <AssistantPage
            projects={projects}
            activeSession={activeSession}
            onSelectProject={handleSelectProject}
          />
        )}
      />
      <Route
        path="/readiness"
        element={withProtectedShell(
          <ReadinessPage
            projects={projects}
            activeSession={activeSession}
            onSelectProject={handleSelectProject}
          />
        )}
      />
      <Route
        path="/settings"
        element={withProtectedShell(
          <SettingsPage
            key={userId || "settings"}
            theme={theme}
            onToggleTheme={toggleTheme}
            profile={user}
            onUpdateProfile={updateProfile}
            projectCount={projects.length}
            onClearAllProjects={handleClearAllProjects}
            onLogout={handleLogout}
            legacyCount={legacyProjects.length}
            importingLegacy={importingLegacy}
            onImportLegacy={handleImportLegacy}
          />
        )}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function AppContent() {
  const [theme, toggleTheme] = useTheme();
  const { user, logout, updateProfile } = useAuth();

  return (
    <WorkspaceRoutes
      key={user?.id || "guest"}
      user={user}
      logout={logout}
      updateProfile={updateProfile}
      theme={theme}
      toggleTheme={toggleTheme}
    />
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
