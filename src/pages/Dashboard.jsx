export default function Dashboard({
  providers = [],
  recipients = [],
  distributions = [],
}) {
  // Calculate the total amount of food available.
  const totalFood = providers.reduce(
    (total, provider) => total + Number(provider.quantity || 0),
    0
  );

  // Count the registered providers.
  const totalProviders = providers.length;

  // Count the registered recipients.
  const totalRecipients = recipients.length;

  // Count completed distributions.
  const completedDonations = distributions.filter(
    (item) => item.status === "Completed"
  ).length;

  const stats = [
    {
      title: "Food Available",
      value: `${totalFood} kg`,
      description: "Total available surplus food",
      icon: "🍱",
    },
    {
      title: "Active Providers",
      value: totalProviders,
      description: "Registered restaurants and hotels",
      icon: "🏪",
    },
    {
      title: "Recipients",
      value: totalRecipients,
      description: "Registered charities and care homes",
      icon: "❤️",
    },
    {
      title: "Completed Donations",
      value: completedDonations,
      description: "Successfully completed distributions",
      icon: "✅",
    },
  ];

  return (
    <>
      <section className="dashboard-welcome">
        <div className="welcome-copy">
          <span className="welcome-kicker">THE POWER OF SHARING</span>
          <h3>Small actions.<br/><em>Big impact.</em></h3>
          <p>One connected network can turn surplus into support, and waste into hope.</p>
          <div className="welcome-footnote"><span>✳</span> Together, we make every meal count.</div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/>
          <div className="plate-art"><span>✿</span><small>FOOD<br/>FOR ALL</small></div>
          <span className="art-leaf leaf-one">❧</span><span className="art-leaf leaf-two">❧</span>
          <span className="art-spark spark-one">✦</span><span className="art-spark spark-two">✧</span>
        </div>
        <div className="welcome-tag"><span className="online-pulse"/> IMPACT IN MOTION</div>
      </section>

      <section className="dashboard-section-heading">
        <div><p className="eyebrow">LIVE WORKSPACE NUMBERS</p><h3>Food rescue overview</h3><p>Here’s what your network is making possible.</p></div>
        <span className="live-chip"><i/> Live data</span>
      </section>

      <section className="dashboard-stats-grid">
        {stats.map((stat, index) => (
          <div key={stat.title} className={`dashboard-stat-card stat-tone-${index}`}>
            <div className="stat-topline"><span className="stat-icon">{stat.icon}</span><span className="stat-index">0{index + 1}</span></div>
            <p className="stat-title">{stat.title}</p>
            <p className="stat-value">{stat.value}</p>
            <p className="stat-description">{stat.description}</p>
            <div className="stat-bottom-line"/>
          </div>
        ))}
      </section>

      <section className="dashboard-lower-grid">
        <div className="network-card">
          <div className="lower-card-heading"><div><p className="eyebrow">A CONNECTED COMMUNITY</p><h3>Your rescue network</h3></div><span className="network-symbol">⌘</span></div>
          <div className="network-flow">
            <div className="network-node"><span className="network-node-icon">♧</span><div><strong>{totalProviders} providers</strong><small>Food supply partners</small></div></div>
            <span className="flow-line"><i>→</i></span>
            <div className="network-engine"><span>✧</span><strong>RePlate AI</strong><small>Smart matching</small></div>
            <span className="flow-line"><i>→</i></span>
            <div className="network-node"><span className="network-node-icon recipient-icon">♡</span><div><strong>{totalRecipients} recipients</strong><small>Community partners</small></div></div>
          </div>
          <p className="network-note">Your providers and recipients are connected through one smarter food rescue workflow.</p>
        </div>
        <div className="mission-card">
          <span className="mission-icon">✿</span><p className="eyebrow">WHY IT MATTERS</p><h3>Less waste.<br/><em>More care.</em></h3>
          <p>RePlate AI helps make food distribution more thoughtful, efficient and community-focused.</p>
          <div className="mission-footer"><span>RESCUE</span><b>•</b><span>REDISTRIBUTE</span><b>•</b><span>REPEAT</span></div>
        </div>
      </section>

      <section className="dashboard-summary-note"><span>✦</span><p><strong>Your numbers update with your data.</strong> Dashboard totals are calculated from registered providers, recipient needs and completed distributions.</p></section>
    </>
  );
}

