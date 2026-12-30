/**
 * Donor Gamification, Milestone Tiers & Impact Calculator
 * Uses strictly monochromatic Font Awesome icon names
 */

const MILESTONE_TIERS = [
    {
        id: 'first_drop',
        name: 'First Drop Hero',
        minDonations: 1,
        icon: 'fa-droplet',
        desc: 'Completed your first life-saving voluntary donation'
    },
    {
        id: 'life_saver',
        name: 'Life Saver',
        minDonations: 3,
        icon: 'fa-heart-pulse',
        desc: 'Saved up to 9 lives through 3 verified donations'
    },
    {
        id: 'bronze_guardian',
        name: 'Bronze Guardian',
        minDonations: 5,
        icon: 'fa-shield-halved',
        desc: 'Dedicated guardian with 5 verified blood donations'
    },
    {
        id: 'silver_champion',
        name: 'Silver Champion',
        minDonations: 10,
        icon: 'fa-medal',
        desc: 'Extraordinary community champion with 10 donations'
    },
    {
        id: 'golden_legend',
        name: 'Golden Legend',
        minDonations: 20,
        icon: 'fa-trophy',
        desc: 'Elite BloodConnect legend with 20+ verified donations'
    }
];

/**
 * Computes unlocked milestone badges, active tier, next milestone progress, and lives saved
 * @param {number} totalDonations
 * @param {number} [totalUnits]
 * @returns {object}
 */
const computeDonorGamification = (totalDonations = 0, totalUnits = 0) => {
    const count = Math.max(0, parseInt(totalDonations, 10) || 0);
    const units = Math.max(count, parseInt(totalUnits, 10) || 0);

    let currentTier = {
        id: 'starter',
        name: 'Ready Hero',
        icon: 'fa-hand-holding-droplet',
        minDonations: 0
    };

    const badges = MILESTONE_TIERS.map(tier => {
        const unlocked = count >= tier.minDonations;
        if (unlocked) {
            currentTier = tier;
        }
        return {
            ...tier,
            unlocked,
            progressText: unlocked
                ? 'Unlocked'
                : `${count} / ${tier.minDonations} Donations`
        };
    });

    const nextTierRaw = MILESTONE_TIERS.find(t => count < t.minDonations) || null;
    let nextTier = null;
    if (nextTierRaw) {
        const progressPercent = Math.min(100, Math.round((count / nextTierRaw.minDonations) * 100));
        nextTier = {
            name: nextTierRaw.name,
            icon: nextTierRaw.icon,
            targetDonations: nextTierRaw.minDonations,
            donationsNeeded: nextTierRaw.minDonations - count,
            progressPercent
        };
    }

    return {
        totalDonations: count,
        totalUnits: units,
        livesPotentiallySaved: count * 3,
        currentTier,
        nextTier,
        badges
    };
};

module.exports = {
    MILESTONE_TIERS,
    computeDonorGamification
};
