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

// ---------- constants ----------

const menuItems = ["Dashboard", "Providers", "Recipients", "AI Analysis", "Distribution"];

const navIcons = {
  Dashboard: "⌂",
  Providers: "♧",
  Recipients: "♡",
  "AI Analysis": "✧",
  Distribution: "⇢",
};

const pageMeta = {
  Dashboard: {
    eyebrow: "YOUR IMPACT AT A GLANCE",
    title: "Good morning, Admin",
    subtitle: "Every meal rescued is a step toward a better tomorrow.",
    icon: "✦",
  },
  Providers: {
    eyebrow: "FOOD SUPPLY NETWORK",
    title: "Food providers",
    subtitle: "Manage restaurants, hotels and kitchens sharing surplus food.",
    icon: "♧",
  },
  Recipients: {
    eyebrow: "COMMUNITY NEEDS",
    title: "Food recipients",
    subtitle: "Connect available meals with charities and communities in need.",
    icon: "♡",
  },
  "AI Analysis": {
    eyebrow: "INTELLIGENCE CENTER",
    title: "AI analysis",
    subtitle: "Turn food supply and community demand into smarter decisions.",
    icon: "✧",
  },
  Distribution: {
    eyebrow: "LAST-MILE IMPACT",
    title: "Smart distribution",
    subtitle: "Track allocations and get rescued food where it matters most.",
    icon: "↗",
  },
};

const algoKeys = ["clustering", "search", "csp", "map", "supervised", "traditionalVsAI"];

const emptyProviderForm = {
  name: "",
  type: "Restaurant",
  location: "",
  food: "",
  quantity: "",
  expiry: "",
  latitude: "",
  longitude: "",
};

const emptyRecipientForm = {
  name: "",
  type: "Charity",
  location: "",
  food: "",
  quantity: "",
  neededBy: "",
  latitude: "",
  longitude: "",
};

function makeEmptyApiResults() {
  return {
    supervised: null,
    clustering: null,
    search: null,
    csp: null,
    traditionalVsAI: null,
    map: { locations: [], routes: [] },
  };
}

// loading + error for every analysis section
function makeAlgoStates(loading = false, error = null) {
  const states = {};
  algoKeys.forEach((key) => {
    states[key] = { loading, error };
  });
  return states;
}

// use the module status from the backend to set each section's state
function buildAlgorithmStates(modules = {}) {
  const states = {};

  algoKeys.forEach((key) => {
    const mod = modules[key];
    const failed = mod?.status === "error" || mod?.status === "not_implemented";

    states[key] = {
      loading: false,
      error: failed ? mod.message || "This module returned an error." : null,
    };
  });

  return states;
}

// lowercase + trim so "Rice " and "rice" are the same
function clean(value) {
  return String(value || "").trim().toLowerCase();
}

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [providers, setProviders] = useState([]);
  const [recipients, setRecipients] = useState([]);
  const [distributions, setDistributions] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [showRecipientForm, setShowRecipientForm] = useState(false);

  const [formData, setFormData] = useState(emptyProviderForm);
  const [recipientFormData, setRecipientFormData] = useState(emptyRecipientForm);

  // loading the data from the backend
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  // ai analysis
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [apiResults, setApiResults] = useState(makeEmptyApiResults);
  const [analysisResults, setAnalysisResults] = useState(null);

  // every section has its own state, right now they all use the same request
  // so they change together (will be useful if we split the endpoints later)
  const [algorithmStates, setAlgorithmStates] = useState(makeAlgoStates);

  // ---------- load data ----------

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchProviders(), fetchRecipients(), fetchDistributions()])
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

    Promise.all([fetchProviders(), fetchRecipients(), fetchDistributions()])
      .then(([loadedProviders, loadedRecipients, loadedDistributions]) => {
        setProviders(loadedProviders);
        setRecipients(loadedRecipients);
        setDistributions(loadedDistributions);
      })
      .catch((error) => setDataError(describeError(error)))
      .finally(() => setDataLoading(false));
  }

  // clear old analysis when the data changes
  function resetAnalysis() {
    setAnalysisResults(null);
    setApiResults(makeEmptyApiResults());
    setApiError(null);
    setAlgorithmStates(makeAlgoStates());
  }

  function goToPage(page) {
    setActivePage(page);
    setShowForm(false);
    setShowRecipientForm(false);
    setMobileMenuOpen(false);
  }

  // ---------- providers ----------

  function handleInputChange(event) {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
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
      window.alert("Please enter valid provider information and quantity.");
      return;
    }

    const position = parseCoordinates(formData.latitude, formData.longitude);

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

    setProviders((prev) => [...prev, savedProvider]);
    setFormData(emptyProviderForm);
    setShowForm(false);
    resetAnalysis();
  }

  async function handleDeleteProvider(providerId) {
    const confirmed = window.confirm("Are you sure you want to delete this provider?");
    if (!confirmed) return;

    try {
      await deleteProvider(providerId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    refreshDistributions();
    setProviders((prev) => prev.filter((provider) => provider.id !== providerId));
    resetAnalysis();
  }

  // ---------- recipients ----------

  function handleRecipientInputChange(event) {
    const { name, value } = event.target;
    setRecipientFormData((prev) => ({ ...prev, [name]: value }));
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
      window.alert("Please enter valid recipient information and quantity.");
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

    setRecipients((prev) => [...prev, savedRecipient]);
    setRecipientFormData(emptyRecipientForm);
    setShowRecipientForm(false);
    resetAnalysis();
  }

  async function handleDeleteRecipient(recipientId) {
    const confirmed = window.confirm("Are you sure you want to delete this recipient?");
    if (!confirmed) return;

    try {
      await deleteRecipient(recipientId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    refreshDistributions();
    setRecipients((prev) => prev.filter((recipient) => recipient.id !== recipientId));
    resetAnalysis();
  }

  // ---------- local matching ----------

  // match providers and recipients that have the same food and the same location
  function generateLocalMatches(providersData, recipientsData) {
    const results = [];

    // how much each provider still has / each recipient still needs
    const providerLeft = providersData.map((p) => Number(p.quantity) || 0);
    const recipientLeft = recipientsData.map((r) => Number(r.quantity) || 0);

    providersData.forEach((provider, i) => {
      recipientsData.forEach((recipient, j) => {
        const available = providerLeft[i];
        const needed = recipientLeft[j];

        if (available <= 0 || needed <= 0) return;

        const sameFood = clean(provider.food) === clean(recipient.food);
        const sameLocation = clean(provider.location) === clean(recipient.location);

        if (!sameFood || !sameLocation) return;

        const matchedQuantity = Math.min(available, needed);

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

        // subtract what we just matched
        providerLeft[i] -= matchedQuantity;
        recipientLeft[j] -= matchedQuantity;
      });
    });

    return results;
  }

  // ---------- ai analysis ----------

  async function handleRunAnalysis() {
    if (apiLoading) return;

    if (!providers.length || !recipients.length) {
      setApiError("You need at least one provider and one recipient to run the analysis.");
      return;
    }

    setApiLoading(true);
    setApiError(null);
    setApiResults(makeEmptyApiResults());
    setAnalysisResults(null);

    // demo mode: use the mock response
    // put VITE_USE_MOCK_DATA=false in .env when the backend is ready
    if (import.meta.env.VITE_USE_MOCK_DATA !== "false") {
      setAnalysisResults(generateLocalMatches(providers, recipients));
      setApiResults(mockAnalysisResponse.data);
      setAlgorithmStates(makeAlgoStates());
      setApiLoading(false);
      return;
    }

    setAlgorithmStates(makeAlgoStates(true));

    try {
      setAnalysisResults(generateLocalMatches(providers, recipients));

      const response = await fetchAnalysis({ providers, recipients });
      const normalized = normalizeApiResponse(response);

      if (!normalized.success) {
        throw new Error(normalized.error.message);
      }

      const data = normalized.data ?? {};

      const normalizedResults = {
        supervised: data.supervised ?? null,
        clustering: data.clustering ?? null,
        search: data.search ?? null,
        csp: data.csp ?? null,
        traditionalVsAI: data.traditionalVsAI ?? null,
        map: {
          locations: Array.isArray(data.map?.locations) ? data.map.locations : [],
          routes: Array.isArray(data.map?.routes) ? data.map.routes : [],
        },
      };

      setApiResults(normalizedResults);
      setApiError(null);
      setAlgorithmStates(buildAlgorithmStates(normalized.meta?.modules));

      console.log("AI Analysis Results:", normalizedResults, normalized.meta);
    } catch (error) {
      console.error("AI Analysis Error:", error);

      const message = describeError(error);
      setApiError(message);
      setAlgorithmStates(makeAlgoStates(false, message));
    } finally {
      setApiLoading(false);
    }
  }

  // for now every section runs the same request
  function handleRetryAlgorithm(algorithmKey) {
    if (!algoKeys.includes(algorithmKey)) return;
    if (apiLoading) return;

    handleRunAnalysis();
  }

  // ---------- distribution ----------

  function refreshDistributions() {
    fetchDistributions()
      .then(setDistributions)
      .catch((error) => setDataError(describeError(error)));
  }

  async function handleCreateDistribution(result) {
    const alreadyAdded = distributions.some(
      (distribution) => distribution.matchId === result.id
    );

    if (alreadyAdded) {
      window.alert("This match has already been added to Distribution.");
      return;
    }

    try {
      // backend checks the quantities and duplicates too
      const created = await createDistribution({
        matchId: result.id,
        providerId: result.providerId,
        recipientId: result.recipientId,
        quantity: result.matchedQuantity,
      });

      setDistributions((prev) => [...prev, created]);
    } catch (error) {
      window.alert(describeError(error));
    }
  }

  async function handleCompleteDistribution(distributionId) {
    try {
      const updated = await completeDistribution(distributionId);

      setDistributions((prev) =>
        prev.map((distribution) =>
          distribution.id === distributionId ? updated : distribution
        )
      );
    } catch (error) {
      window.alert(describeError(error));
    }
  }

  async function handleDeleteDistribution(distributionId) {
    const confirmed = window.confirm("Are you sure you want to delete this distribution?");
    if (!confirmed) return;

    try {
      await deleteDistribution(distributionId);
    } catch (error) {
      window.alert(describeError(error));
      return;
    }

    setDistributions((prev) =>
      prev.filter((distribution) => distribution.id !== distributionId)
    );
  }

  // ---------- ui ----------

  const currentMeta = pageMeta[activePage] || pageMeta.Dashboard;
  const isDashboard = activePage === "Dashboard";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* dark background behind the sidebar on mobile */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[25] bg-[#1d302b66] backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[275px] flex-col border-r border-[#edf0e5] bg-paper px-[19px] pt-7 pb-[18px] transition-transform duration-200 md:w-[264px] md:translate-x-0 ${mobileMenuOpen
            ? "translate-x-0 shadow-[15px_0_40px_#1c34231c]"
            : "-translate-x-[105%]"
          }`}
      >
        <div className="flex items-center gap-3 px-2 pb-9">
          <div className="relative grid size-[43px] place-items-center rounded-[15px_15px_15px_5px] bg-[linear-gradient(145deg,#6a9d3e,#286a43)] text-[23px] font-extrabold text-white shadow-[0_8px_18px_#397a4430]">
            R
            <span className="absolute -top-1.5 -right-1.5 text-[15px] text-[#f4b15e]">✦</span>
          </div>
          <div>
            <h1 className="m-0 text-[21px] font-extrabold tracking-[-.8px] text-[#294332]">
              RePlate<span className="ml-[3px] text-[#79a847]">AI</span>
            </h1>
            <p className="mt-[3px] text-[8px] font-extrabold tracking-[1.6px] text-[#9aa493]">
              FOOD RESCUE NETWORK
            </p>
          </div>
        </div>

        <div className="px-3 pb-[11px] text-[9px] font-extrabold tracking-[1.7px] text-[#a1aa9a]">
          WORKSPACE
        </div>

        <nav className="grid gap-1.5">
          {menuItems.map((item) => {
            const active = activePage === item;

            return (
              <button
                key={item}
                type="button"
                onClick={() => goToPage(item)}
                className={`flex min-h-12 w-full items-center gap-[13px] rounded-[13px] px-[13px] text-left text-[13px] font-semibold transition hover:translate-x-0.5 hover:bg-[#f4f7ec] hover:text-green-dark ${active
                    ? "bg-[linear-gradient(100deg,#eaf3d7,#f5f8e9)] text-[#285b37] shadow-[inset_3px_0_#77a84b]"
                    : "text-[#778276]"
                  }`}
              >
                <span
                  className={`grid size-[27px] place-items-center rounded-[9px] text-lg ${active ? "bg-[#dcebbd] text-[#386b3b]" : "bg-[#f2f5eb] text-[#6b8d4e]"
                    }`}
                >
                  {navIcons[item]}
                </span>
                <span>{item}</span>
                {active && <span className="ml-auto size-1.5 rounded-full bg-[#7aa64c]" />}
              </button>
            );
          })}
        </nav>

        {/* mission card at the bottom of the sidebar */}
        <div className="mt-auto overflow-hidden rounded-[18px] border border-[#e4edcf] bg-[linear-gradient(145deg,#f5f8e9,#edf4d9)] px-4 pt-[18px] pb-[13px]">
          <div className="text-[22px] text-[#80a54f]">✳</div>
          <p className="mt-2 mb-1.5 text-[8px] font-extrabold tracking-[1.4px] text-[#87976f]">
            OUR SHARED MISSION
          </p>
          <h3 className="m-0 font-serif text-[22px] leading-[1.08] text-[#315b39]">
            Good food.
            <br />
            Better future.
          </h3>
          <p className="mt-[9px] max-w-[175px] text-[10px] leading-[1.6] text-[#78866d]">
            Rescue surplus. Nourish communities. Reduce waste.
          </p>
          <div className="mt-2 tracking-[8px] text-[#a4c174]">✿　❋　✿</div>
        </div>

        <div className="flex items-center gap-2 px-[5px] pt-[18px] text-[10px] text-[#8e998b]">
          <span className="inline-block size-[7px] flex-none rounded-full bg-[#79b65b] shadow-[0_0_0_4px_#79b65b20]" />
          System workspace
          <span className="ml-auto text-[#b1b9ac]">v1.0</span>
        </div>
      </aside>

      <main className="min-h-screen md:ml-[264px]">
        {/* top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#ebeee3] bg-[#fffefaed] px-[17px] backdrop-blur-sm md:h-[76px] md:px-[27px] lg:px-[42px]">
          <button
            className="grid size-[34px] place-items-center rounded-[10px] border border-[#e7ecdf] bg-paper text-[17px] text-[#456b43] md:hidden"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
          >
            ☰
          </button>

          <div className="mr-auto ml-3 flex items-center gap-[11px] text-[10px] text-[#a0a99c] md:m-0 md:text-[11px]">
            <span>Workspace</span>
            <b className="font-normal text-[#d0d6c9]">/</b>
            <strong className="font-bold text-[#435747]">{activePage}</strong>
          </div>

          <div className="flex items-center gap-[9px] md:gap-[18px]">
            <div className="hidden items-center gap-[9px] rounded-full border border-[#e8efdd] bg-[#f8faef] px-[11px] py-2 text-[10px] font-semibold text-[#68825a] lg:flex">
              <span className="inline-block size-[7px] flex-none rounded-full bg-[#79b65b] shadow-[0_0_0_4px_#79b65b20]" />
              All systems operational
            </div>

            <button
              className="hidden size-[34px] rounded-[11px] border border-line bg-white text-xl text-[#64804d] transition hover:rotate-45 hover:bg-[#f5f8eb] sm:block"
              type="button"
              onClick={handleReloadData}
              title="Refresh data"
            >
              ↻
            </button>

            <div className="flex items-center gap-[9px] border-l border-[#edf0e7] pl-[9px] md:pl-[17px]">
              <div className="grid size-[34px] place-items-center rounded-xl bg-[#e7efcf] text-[13px] font-extrabold text-[#456a39]">
                A
              </div>
              <div className="hidden md:block">
                <strong className="block text-[11px] text-[#455448]">Admin</strong>
                <span className="mt-0.5 block text-[9px] text-[#a1a99d]">Workspace owner</span>
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1500px] px-[15px] pt-[22px] pb-[15px] md:px-[27px] md:pt-[35px] lg:px-[42px]">
          {/* page title box */}
          <section
            className={`relative mb-[27px] flex items-center justify-between overflow-hidden rounded-2xl border p-5 md:rounded-[20px] md:px-[29px] md:py-[23px] ${isDashboard
                ? "min-h-[120px] border-[#e1ebce] bg-[radial-gradient(circle_at_88%_20%,#e7f1c8_0,transparent_28%),linear-gradient(110deg,#fffefa,#f5f8e8)] md:min-h-[148px]"
                : "min-h-[120px] border-[#e8eddd] bg-[linear-gradient(105deg,#fffefa_0%,#f8faee_72%,#f1f6df_100%)] md:min-h-[126px]"
              }`}
          >
            <div>
              <p className="mb-[9px] text-[8px] font-extrabold tracking-[1.2px] text-[#8aa263] md:text-[9px] md:tracking-[1.8px]">
                {currentMeta.eyebrow}
              </p>
              <h2 className="m-0 font-serif text-[25px] font-semibold tracking-[-.8px] text-[#2e4834] md:text-[34px]">
                {currentMeta.title}
              </h2>
              <p className="mt-2 max-w-[270px] text-[11px] leading-[1.6] text-[#899486] md:max-w-none md:text-xs">
                {currentMeta.subtitle}
              </p>
            </div>

            <div
              className="relative mr-1.5 grid size-[42px] min-w-[42px] place-items-center rounded-full border border-[#dfe9c9] bg-[#f4f8e7] text-xl text-[#83a957] sm:size-[54px] md:mr-[26px] md:size-[82px] md:text-[37px]"
              aria-hidden="true"
            >
              <span>{currentMeta.icon}</span>
              <i className="absolute -top-2.5 -right-[9px] text-[17px] text-[#eca75d] not-italic">✦</i>
              <div className="absolute -inset-1.5 rounded-full border border-[#e0eacb] md:-inset-[9px]" />
              <div className="absolute -inset-3 rounded-full border border-dashed border-[#e0eacb] opacity-70 md:-inset-[18px]" />
            </div>
          </section>

          {dataLoading && (
            <p className="mb-[18px] rounded-xl border border-[#e4ebd7] bg-[#f4f8e9] px-4 py-3 text-xs text-[#69804f]">
              Loading your workspace data...
            </p>
          )}

          {dataError && (
            <div className="mb-[18px] flex items-center justify-between gap-[15px] rounded-xl border border-[#f3d6ca] bg-[#fff3ee] px-4 py-3 text-xs text-[#a6533c]">
              <span className="whitespace-pre-line">{dataError}</span>
              <button
                type="button"
                className="rounded-lg bg-[#a6533c] px-3 py-[7px] text-[11px] text-white"
                onClick={handleReloadData}
              >
                Try again ↗
              </button>
            </div>
          )}

          {/* "page-content" class is used in index.css for the other pages */}
          <div className="page-content animate-[fadeIn_.35s_ease_both]" key={activePage}>
            {activePage === "Dashboard" ? (
              <Dashboard
                providers={providers}
                recipients={recipients}
                distributions={distributions}
              />
            ) : activePage === "Providers" ? (
              <Providers
                providers={providers}
                showForm={showForm}
                setShowForm={setShowForm}
                formData={formData}
                handleAddProvider={handleAddProvider}
                handleInputChange={handleInputChange}
                handleDeleteProvider={handleDeleteProvider}
              />
            ) : activePage === "Recipients" ? (
              <Recipients
                recipients={recipients}
                showRecipientForm={showRecipientForm}
                setShowRecipientForm={setShowRecipientForm}
                recipientFormData={recipientFormData}
                handleAddRecipient={handleAddRecipient}
                handleRecipientInputChange={handleRecipientInputChange}
                handleDeleteRecipient={handleDeleteRecipient}
                apiResults={apiResults}
              />
            ) : activePage === "AI Analysis" ? (
              <AIAnalysis
                providers={providers}
                recipients={recipients}
                analysisResults={analysisResults}
                handleRunAnalysis={handleRunAnalysis}
                apiResults={apiResults}
                apiLoading={apiLoading}
                apiError={apiError}
                algorithmStates={algorithmStates}
                handleRetryAlgorithm={handleRetryAlgorithm}
              />
            ) : activePage === "Distribution" ? (
              <Distribution
                distributions={distributions}
                analysisResults={analysisResults}
                handleCreateDistribution={handleCreateDistribution}
                handleCompleteDistribution={handleCompleteDistribution}
                handleDeleteDistribution={handleDeleteDistribution}
              />
            ) : (
              <section className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm">
                <h3 className="text-xl font-semibold">{activePage}</h3>
                <p className="mt-2 text-gray-500">This page is under development.</p>
              </section>
            )}
          </div>

          <footer className="mt-[34px] flex justify-between gap-2.5 border-t border-line px-0.5 pt-[17px] pb-2 text-[8px] text-[#a0a99b] md:text-[9px]">
            <span>© 2026 RePlate AI</span>
            <span>
              Designed for a world with less food waste{" "}
              <b className="text-[13px] text-[#94b55f]">✳</b>
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
