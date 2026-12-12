
"""UNSUPERVISED LEARNING (K-Means)
Group recipient charities by demand pattern.
"""

import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler


def run(context):
    k = 3
    recipients = context.recipients

    # Check the minimum number of recipients.
    if len(recipients) < k:
        return None

    valid_recipients = []
    features = []

    # Use latitude, longitude, and quantity as features.
    for recipient in recipients:
        latitude = recipient.get("latitude")
        longitude = recipient.get("longitude")
        quantity = recipient.get("quantity")

        # Skip recipients with missing or invalid features.
        try:
            values = [
                float(latitude),
                float(longitude),
                float(quantity)
            ]
        except (TypeError, ValueError):
            continue

        if not np.isfinite(values).all():
            continue

        valid_recipients.append(recipient)
        features.append(values)

    # Check that enough valid recipients are available.
    if len(valid_recipients) < k:
        return None

    X = np.array(features, dtype=float)

    # Check that there are enough distinct feature combinations.
    if len(np.unique(X, axis=0)) < k:
        return None

    # Normalize the features.
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Apply K-Means.
    model = KMeans(
        n_clusters=k,
        random_state=42,
        n_init=10
    )

    cluster_ids = model.fit_predict(X_scaled)

    # Make sure all three clusters were formed.
    if len(np.unique(cluster_ids)) < k:
        return None

    # Convert centroids back to the original feature scale.
    centers = scaler.inverse_transform(model.cluster_centers_)

    # Calculate the average quantity in each cluster.
    average_quantities = {}

    for cluster_id in range(k):
        members = X[cluster_ids == cluster_id]

        average_quantities[cluster_id] = float(
            np.mean(members[:, 2])
        )

    # Sort clusters from highest to lowest demand.
    sorted_clusters = sorted(
        average_quantities,
        key=average_quantities.get,
        reverse=True
    )

    labels = [
        "High Demand",
        "Medium Demand",
        "Low Demand"
    ]

    cluster_labels = {
        cluster_id: labels[index]
        for index, cluster_id in enumerate(sorted_clusters)
    }

    # Prepare the output for the frontend.
    clusters = []

    for cluster_id in range(k):
        members = [
            recipient
            for recipient, assigned_id in zip(
                valid_recipients, cluster_ids
            )
            if assigned_id == cluster_id
        ]

        clusters.append({
            "cluster_id": cluster_id + 1,
            "label": cluster_labels[cluster_id],
            "members_count": len(members),
            "items": [
                recipient["name"]
                for recipient in members
            ],
            "centroid": {
                "x": float(centers[cluster_id][1]),
                "y": float(centers[cluster_id][0])
            }
        })

    return {
        "k": k,
        "clusters": clusters
    }


