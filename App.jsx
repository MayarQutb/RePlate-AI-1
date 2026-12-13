import { useEffect, useState } from "react";

import {
  completeDistribution,
  createDistribution,
  createProvider,
  createRecipient,
  deleteDistribution,
  deleteProvider,
  deleteRecipient,
  describeError,
  fetchAnalysis,
  fetchDistributions,
  fetchProviders,
  fetchRecipients,
} from "./services/api";
import { mockAnalysisResponse } from "./data/mockAnalysisData";
import { normalizeApiResponse } from "./utils/apiResponse";
import { parseCoordinates } from "./utils/coordinates";

import Providers from "./pages/Providers.jsx";
import Recipients from "./pages/Recipients.jsx";
import AIAnalysis from "./pages/AIAnalysis.jsx";
import Distribution from "./pages/Distribution.jsx";
import Dashboard from "./pages/Dashboard.jsx";

// ========================================
// 1. CONSTANTS
// ========================================

const menuItems = [
  "Dashboard",
  "Providers",
  "Recipients",
  "AI Analysis",
  "Distribution",
];

function createEmptyApiResults() {
  return {
    supervised: null,
    clustering: null,
    search: null,
    csp: null,
    traditionalVsAI: null,
    map: {
      locations: [],
      routes: [],
    },
  };
}

function createInitialAlgorithmStates() {
  return {
    clustering: { loading: false, error: null },
    search: { loading: false, error: null },
    csp: { loading: false, error: null },
    map: { loading: false, error: null },
    supervised: { loading: false, error: null },
    traditionalVsAI: { loading: false, error: null },
  };
}

// Turns the backend's meta.modules into per-section UI state.
// "not_implemented" / "error" are shown in the section instead of hiding the problem.
function buildAlgorithmStates(modules = {}) {
  const keys = [
    "clustering",
    "search",
    "csp",
    "map",
    "supervised",
    "traditionalVsAI",
  ];

  return Object.fromEntries(
    keys.map((key) => {
      const module = modules[key];
      const failed =
        module?.status === "error" || module?.status === "not_implemented";

      return [
        key,
        {
          loading: false,
          error: failed
            ? module.message || "This module returned an error."
            : null,
        },
      ];
    })
  );
}

// ========================================
// 2. MAIN APP
// ========================================

function App() {
  // Main states
  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [providers, setProviders] = useState([]);
  const [recipients, setRecipients] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [showRecipientForm, setShowRecipientForm] = useState(false);

  // Data loaded from the backend (providers, recipients, distributions)
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  // API states
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [apiResults, setApiResults] = useState(createEmptyApiResults);
  const [analysisResults, setAnalysisResults] = useState(null);

  // Independent UI states for each algorithm.
  // The current backend integration is one request, so they currently
  // start/finish together. They are separated in state for future endpoints.
  const [algorithmStates, setAlgorithmStates] = useState(
    createInitialAlgorithmStates
  );

  // Distribution states
  const [distributions, setDistributions] = useState([]);

  // Form states
  const [formData, setFormData] = useState({
    name: "",
    type: "Restaurant",
    location: "",
    food: "",
    quantity: "",
    expiry: "",
    latitude: "",
    longitude: "",
  });

  const [recipientFormData, setRecipientFormData] = useState({
    name: "",
    type: "Charity",
    location: "",
    food: "",
    quantity: "",
    neededBy: "",
    latitude: "",
    longitude: "",
  });

  // ========================================
  // 2b. LOAD DATA FROM THE BACKEND
  // ========================================

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetchProviders(),
      fetchRecipients(),
      fetchDistributions(),
    ])
      .then(([loadedProviders, loadedRecipients, loadedDistributions]) => {
        if (cancelled) return;
        setProviders(loadedProviders);
        setRecipients(loadedRecipients);
        setDistributions(loadedDistributions);
        setDataError(null);
      })
      .catch((error) => {
        if (!cancelled) setDataError(describeError(error));
      })
      .finally(() => {
        if (!cancelled) setDataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleReloadData() {
    setDataLoading(true);
    setDataError(null);

    Promise.all([
      fetchProviders(),
      fetchRecipients(),
      fetchDistributions(),
    ])
      .then(([loadedProviders, loadedRecipients, loadedDistributions]) => {
        setProviders(loadedProviders);
        setRecipients(loadedRecipients);
        setDistributions(loadedDistributions);
      })
      .catch((error) => setDataError(describeError(error)))
      .finally(() => setDataLoading(false));
  }

  // ========================================
  // 3. RESET ANALYSIS
  // ========================================

  function resetAnalysis() {
    setAnalysisResults(null);
    setApiResults(createEmptyApiResults());
    setApiError(null);
    setAlgorithmStates(createInitialAlgorithmStates());
  }

  // ========================================
  // 4. PROVIDER FUNCTIONS
  // ========================================

  function handleInputChange(event) {
    const { name, value } = event.target;

    setFormData((previousData) => ({
      ...previousData,
      [name]: value,
    }));
  }

  async function handleAddProvider(event) {
    event.preventDefault();

    const quantity = Number(formData.quantity);

    if (
      !formData.name.trim() ||
      !formData.food.trim() ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      window.alert(
        "Please enter valid provider information and quantity."
      );
      return;
    }

    const position = parseCoordinates(
      formData.latitude,
      formData.longitude
    );

    if (!position.ok) {
      window.alert(position.error);
      return;
    }

    let savedProvider;

    try {
      savedProvider = await createProvider({
        name: formData.name.trim(),
        type: formData.type,
        location: formData.location.trim(),
        food: formData.food.trim(),
        quantity,
        expiry: formData.expiry,
        ...position.coordinates,
      });
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    setProviders((previousProviders) => [
      ...previousProviders,
      savedProvider,
    ]);

    setFormData({
      name: "",
      type: "Restaurant",
      location: "",
      food: "",
      quantity: "",
      expiry: "",
      latitude: "",
      longitude: "",
    });

    setShowForm(false);
    resetAnalysis();
  }

  async function handleDeleteProvider(providerId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this provider?"
    );

    if (!confirmed) return;

    try {
      await deleteProvider(providerId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    refreshDistributions();

    setProviders((previousProviders) =>
      previousProviders.filter((provider) => provider.id !== providerId)
    );

    resetAnalysis();
  }

  // ========================================
  // 5. RECIPIENT FUNCTIONS
  // ========================================

  function handleRecipientInputChange(event) {
    const { name, value } = event.target;

    setRecipientFormData((previousData) => ({
      ...previousData,
      [name]: value,
    }));
  }

  async function handleAddRecipient(event) {
    event.preventDefault();

    const quantity = Number(recipientFormData.quantity);

    if (
      !recipientFormData.name.trim() ||
      !recipientFormData.food.trim() ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      window.alert(
        "Please enter valid recipient information and quantity."
      );
      return;
    }

    const position = parseCoordinates(
      recipientFormData.latitude,
      recipientFormData.longitude
    );

    if (!position.ok) {
      window.alert(position.error);
      return;
    }

    let savedRecipient;

    try {
      savedRecipient = await createRecipient({
        name: recipientFormData.name.trim(),
        type: recipientFormData.type,
        location: recipientFormData.location.trim(),
        food: recipientFormData.food.trim(),
        quantity,
        neededBy: recipientFormData.neededBy,
        ...position.coordinates,
      });
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    setRecipients((previousRecipients) => [
      ...previousRecipients,
      savedRecipient,
    ]);

    setRecipientFormData({
      name: "",
      type: "Charity",
      location: "",
      food: "",
      quantity: "",
      neededBy: "",
      latitude: "",
      longitude: "",
    });

    setShowRecipientForm(false);
    resetAnalysis();
  }

  async function handleDeleteRecipient(recipientId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this recipient?"
    );

    if (!confirmed) return;

    try {
      await deleteRecipient(recipientId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    refreshDistributions();

    setRecipients((previousRecipients) =>
      previousRecipients.filter((recipient) => recipient.id !== recipientId)
    );

    resetAnalysis();
  }

  // ========================================
  // 6. LOCAL FOOD MATCHING
  // ========================================

  function generateLocalMatches(providersData, recipientsData) {
    const results = [];

    // Track remaining stock for every provider.
    const providerRemaining = providersData.map(
      (provider) => Number(provider.quantity) || 0
    );

    // Track remaining demand for every recipient.
    const recipientRemaining = recipientsData.map(
      (recipient) => Number(recipient.quantity) || 0
    );

    providersData.forEach((provider, providerIndex) => {
      recipientsData.forEach((recipient, recipientIndex) => {
        const availableQuantity = providerRemaining[providerIndex];
        const neededQuantity = recipientRemaining[recipientIndex];

        if (availableQuantity <= 0 || neededQuantity <= 0) return;

        const providerFood = String(provider.food || "")
          .trim()
          .toLowerCase();

        const recipientFood = String(recipient.food || "")
          .trim()
          .toLowerCase();

        const providerLocation = String(provider.location || "")
          .trim()
          .toLowerCase();

        const recipientLocation = String(recipient.location || "")
          .trim()
          .toLowerCase();

        const sameFood = providerFood === recipientFood;
        const sameLocation = providerLocation === recipientLocation;

        if (!sameFood || !sameLocation) return;

        // Never exceed available stock or recipient demand.
        const matchedQuantity = Math.min(
          availableQuantity,
          neededQuantity
        );

        if (matchedQuantity <= 0) return;

        results.push({
          id: `${provider.id}-${recipient.id}`,
          providerId: provider.id,
          recipientId: recipient.id,
          providerName: provider.name,
          recipientName: recipient.name,
          food: provider.food,
          providerQuantity: Number(provider.quantity),
          recipientQuantity: Number(recipient.quantity),
          matchedQuantity,
          location: provider.location,
        });

        // Update remaining quantities.
        providerRemaining[providerIndex] -= matchedQuantity;
        recipientRemaining[recipientIndex] -= matchedQuantity;
      });
    });

    return results;
  }

  // ========================================
  // 7. AI ANALYSIS
  // ========================================

  async function handleRunAnalysis() {
    if (apiLoading) return;

    if (!providers.length || !recipients.length) {
      const message =
        "You need at least one provider and one recipient to run the analysis.";

      setApiError(message);
      return;
    }

    setApiLoading(true);
    setApiError(null);
    setApiResults(createEmptyApiResults());
    setAnalysisResults(null);

    // Frontend demo mode: run entirely from local mock data, without a backend.
    // Set VITE_USE_MOCK_DATA=false in .env to enable the real API request later.
    if (import.meta.env.VITE_USE_MOCK_DATA !== "false") {
      const localResults = generateLocalMatches(providers, recipients);
      const demoData = mockAnalysisResponse.data;
      setAnalysisResults(localResults);
      setApiResults(demoData);
      setAlgorithmStates(createInitialAlgorithmStates());
      setApiLoading(false);
      return;
    }

    // Start each section's UI state.
    setAlgorithmStates({
      clustering: { loading: true, error: null },
      search: { loading: true, error: null },
      csp: { loading: true, error: null },
      map: { loading: true, error: null },
      supervised: { loading: true, error: null },
      traditionalVsAI: { loading: true, error: null },
    });

    try {
      // STEP 1: LOCAL FOOD MATCHING (used by the Food Matching Results section)
      const localResults = generateLocalMatches(providers, recipients);
      setAnalysisResults(localResults);

      // STEP 2: SEND DATA TO BACKEND
      const response = await fetchAnalysis({
        providers,
        recipients,
      });

      // STEP 3: UNWRAP THE STANDARD ENVELOPE { success, data, error, meta }
      const normalized = normalizeApiResponse(response);

      if (!normalized.success) {
        throw new Error(normalized.error.message);
      }

      const data = normalized.data ?? {};

      // STEP 4: KEEP ONLY WHAT THE VISUALIZATIONS READ
      const normalizedResults = {
        supervised: data.supervised ?? null,
        clustering: data.clustering ?? null,
        search: data.search ?? null,
        csp: data.csp ?? null,
        traditionalVsAI: data.traditionalVsAI ?? null,
        map: {
          locations: Array.isArray(data.map?.locations)
            ? data.map.locations
            : [],
          routes: Array.isArray(data.map?.routes) ? data.map.routes : [],
        },
      };

      // STEP 5: SAVE RESULTS + PER-SECTION STATUS (meta.modules)
      setApiResults(normalizedResults);
      setApiError(null);
      setAlgorithmStates(buildAlgorithmStates(normalized.meta?.modules));

      console.log("AI Analysis Results:", normalizedResults, normalized.meta);
    } catch (error) {
      console.error("AI Analysis Error:", error);

      const message = describeError(error);

      setApiError(message);

      // One shared request: a failure is shown in every section.
      setAlgorithmStates({
        clustering: { loading: false, error: message },
        search: { loading: false, error: message },
        csp: { loading: false, error: message },
        map: { loading: false, error: message },
        supervised: { loading: false, error: message },
        traditionalVsAI: { loading: false, error: message },
      });
    } finally {
      setApiLoading(false);
    }
  }

  // Retry button for a specific algorithm section.
  // Until separate backend endpoints exist, this reruns the shared request.
  function handleRetryAlgorithm(algorithmKey) {
    const validAlgorithms = [
      "clustering",
      "search",
      "csp",
      "map",
      "supervised",
      "traditionalVsAI",
    ];

    if (!validAlgorithms.includes(algorithmKey)) return;
    if (apiLoading) return;

    handleRunAnalysis();
  }

  // ========================================
  // 8. DISTRIBUTION FUNCTIONS
  // ========================================

  function refreshDistributions() {
    fetchDistributions()
      .then(setDistributions)
      .catch((error) => setDataError(describeError(error)));
  }

  async function handleCreateDistribution(result) {
    const alreadyDistributed = distributions.some(
      (distribution) => distribution.matchId === result.id
    );

    if (alreadyDistributed) {
      window.alert(
        "This match has already been added to Distribution."
      );
      return;
    }

    try {
      // The backend checks provider stock, recipient need and duplicates.
      const created = await createDistribution({
        matchId: result.id,
        providerId: result.providerId,
        recipientId: result.recipientId,
        quantity: result.matchedQuantity,
      });

      setDistributions((previousDistributions) => [
        ...previousDistributions,
        created,
      ]);
    } catch (error) {
      window.alert(describeError(error));
    }
  }

  async function handleCompleteDistribution(distributionId) {
    try {
      const updated = await completeDistribution(distributionId);

      setDistributions((previousDistributions) =>
        previousDistributions.map((distribution) =>
          distribution.id === distributionId ? updated : distribution
        )
      );
    } catch (error) {
      window.alert(describeError(error));
    }
  }

  async function handleDeleteDistribution(distributionId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this distribution?"
    );

    if (!confirmed) return;

    try {
      await deleteDistribution(distributionId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    setDistributions((previousDistributions) =>
      previousDistributions.filter(
        (distribution) => distribution.id !== distributionId
      )
    );
  }

  // ========================================
  // 9. MAIN APPLICATION UI
  // ========================================

  const pageMeta = {
    Dashboard: { eyebrow: "YOUR IMPACT AT A GLANCE", title: "Good morning, Admin", subtitle: "Every meal rescued is a step toward a better tomorrow.", icon: "✦" },
    Providers: { eyebrow: "FOOD SUPPLY NETWORK", title: "Food providers", subtitle: "Manage restaurants, hotels and kitchens sharing surplus food.", icon: "♧" },
    Recipients: { eyebrow: "COMMUNITY NEEDS", title: "Food recipients", subtitle: "Connect available meals with charities and communities in need.", icon: "♡" },
    "AI Analysis": { eyebrow: "INTELLIGENCE CENTER", title: "AI analysis", subtitle: "Turn food supply and community demand into smarter decisions.", icon: "✧" },
    Distribution: { eyebrow: "LAST-MILE IMPACT", title: "Smart distribution", subtitle: "Track allocations and get rescued food where it matters most.", icon: "↗" },
  };
  const currentMeta = pageMeta[activePage] || pageMeta.Dashboard;
  const navIcons = { Dashboard: "⌂", Providers: "♧", Recipients: "♡", "AI Analysis": "✧", Distribution: "⇢" };

  return (
    <div className="app-shell">
      <div className={`sidebar-backdrop ${mobileMenuOpen ? "is-visible" : ""}`} onClick={() => setMobileMenuOpen(false)} />
      <aside className={`app-sidebar ${mobileMenuOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><span>R</span><i>✦</i></div>
          <div><h1>RePlate<span>AI</span></h1><p>FOOD RESCUE NETWORK</p></div>
        </div>
        <div className="sidebar-caption">WORKSPACE</div>
        <nav className="app-nav">
          {menuItems.map((item) => (
            <button key={item} type="button" onClick={() => { setActivePage(item); setShowForm(false); setShowRecipientForm(false); setMobileMenuOpen(false); }} className={`nav-link ${activePage === item ? "active" : ""}`}>
              <span className="nav-icon">{navIcons[item]}</span><span>{item}</span>{activePage === item && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-impact-card">
          <div className="impact-spark">✳</div>
          <p className="impact-label">OUR SHARED MISSION</p>
          <h3>Good food.<br/>Better future.</h3>
          <p>Rescue surplus. Nourish communities. Reduce waste.</p>
          <div className="impact-leaves">✿　❋　✿</div>
        </div>
        <div className="sidebar-footer"><span className="online-pulse"/> System workspace <span>v1.0</span></div>
      </aside>

      <main className="app-main">
        <header className="topbar">
          <button className="mobile-menu-toggle" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation">☰</button>
          <div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{activePage}</strong></div>
          <div className="topbar-actions">
            <div className="system-status"><span className="online-pulse"/> All systems operational</div>
            <button className="refresh-button" type="button" onClick={handleReloadData} title="Refresh data">↻</button>
            <div className="admin-profile"><div className="avatar">A</div><div><strong>Admin</strong><span>Workspace owner</span></div></div>
          </div>
        </header>

        <div className="page-container">
          <section className={`page-intro ${activePage === "Dashboard" ? "dashboard-intro" : ""}`}>
            <div><p className="eyebrow">{currentMeta.eyebrow}</p><h2>{currentMeta.title}</h2><p className="page-subtitle">{currentMeta.subtitle}</p></div>
            <div className="intro-decoration" aria-hidden="true"><span>{currentMeta.icon}</span><i>✦</i></div>
          </section>

          {dataLoading && <p className="status-banner loading-banner">Loading your workspace data...</p>}
          {dataError && <div className="status-banner error-banner"><span className="whitespace-pre-line">{dataError}</span><button type="button" onClick={handleReloadData}>Try again ↗</button></div>}

          <div className="page-content" key={activePage}>
            {activePage === "Dashboard" ? (
              <Dashboard providers={providers} recipients={recipients} distributions={distributions} />
            ) : activePage === "Providers" ? (
              <Providers providers={providers} showForm={showForm} setShowForm={setShowForm} formData={formData} handleAddProvider={handleAddProvider} handleInputChange={handleInputChange} handleDeleteProvider={handleDeleteProvider} />
            ) : activePage === "Recipients" ? (
              <Recipients recipients={recipients} showRecipientForm={showRecipientForm} setShowRecipientForm={setShowRecipientForm} recipientFormData={recipientFormData} handleAddRecipient={handleAddRecipient} handleRecipientInputChange={handleRecipientInputChange} handleDeleteRecipient={handleDeleteRecipient} apiResults={apiResults} />
            ) : activePage === "AI Analysis" ? (
              <AIAnalysis providers={providers} recipients={recipients} analysisResults={analysisResults} handleRunAnalysis={handleRunAnalysis} apiResults={apiResults} apiLoading={apiLoading} apiError={apiError} algorithmStates={algorithmStates} handleRetryAlgorithm={handleRetryAlgorithm} />
            ) : activePage === "Distribution" ? (
              <Distribution distributions={distributions} analysisResults={analysisResults} handleCreateDistribution={handleCreateDistribution} handleCompleteDistribution={handleCompleteDistribution} handleDeleteDistribution={handleDeleteDistribution} />
            ) : (
              <section className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm"><h3 className="text-xl font-semibold">{activePage}</h3><p className="mt-2 text-gray-500">This page is under development.</p></section>
            )}
          </div>
          <footer className="app-footer"><span>© 2026 RePlate AI</span><span>Designed for a world with less food waste <b>✳</b></span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
