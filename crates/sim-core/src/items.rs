//! Equipment, Affix, Set-Bonus, and Optical Light-Forging System for `sim-core`.
//!
//! Bridges the sandbox's Arcane Optics system directly into ARPG character progression:
//! forging weapons/armor inside an Overclocked (optical power >= 60) Light Forge
//! deterministically shifts rarity rolls toward Epic / Relic tiers and embeds spectral cores.

use crate::PowerStatus;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Rarity {
    Common,
    Uncommon,
    Rare,
    Epic,
    Relic,
}

impl Rarity {
    pub fn stat_multiplier_pct(self) -> u32 {
        match self {
            Rarity::Common => 100,
            Rarity::Uncommon => 118,
            Rarity::Rare => 138,
            Rarity::Epic => 165,
            Rarity::Relic => 200,
        }
    }

    pub fn affix_slots(self) -> usize {
        match self {
            Rarity::Common => 1,
            Rarity::Uncommon => 2,
            Rarity::Rare => 3,
            Rarity::Epic | Rarity::Relic => 4,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WeaponKind {
    Katana,
    Greatsword,
    ArcaneGun,
    ArcaneStaff,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EquipSlot {
    MainWeapon,
    SubWeapon,
    Helmet,
    Chestplate,
    Boots,
    Accessory,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ArmorSet {
    None,
    GaleRanger,    // 2pc: +15% MoveSpd, -25% Dash cost; 3pc: Perfect Dodge -> +50% Crit
    CrystalWarden, // 2pc: +45 HP, +12 Armor; 3pc: 25% damage shield counter
    PrismArcanist, // 2pc: -25% Skill CD, +20% Elem; 3pc: Skill fires +2 homing prism bolts
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AffixKind {
    AttackFlat,
    CritRatePct,
    CritDmgPct,
    AttackSpeedPct,
    MoveSpeedPct,
    MaxHpFlat,
    ArmorFlat,
    LifestealPct,
    CooldownReductionPct,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Affix {
    pub kind: AffixKind,
    pub value: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EquipmentItem {
    pub id: u32,
    pub name: String,
    pub slot: EquipSlot,
    pub weapon_kind: Option<WeaponKind>,
    pub rarity: Rarity,
    pub set: ArmorSet,
    pub base_atk: u32,
    pub base_hp: u32,
    pub base_armor: u32,
    pub affixes: Vec<Affix>,
    /// Optional Light-Forged spectral core mask (1=Red Flame, 2=Green Life, 4=Blue Frost, 5=Purple Arcane)
    pub light_core_mask: u8,
}

/// Aggregated combat stats computed deterministically from all 9 equipped slots + set bonuses.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HeroCombatStats {
    pub attack: u32,
    pub max_hp: u32,
    pub armor: u32,
    pub crit_rate_pct: u32,
    pub crit_dmg_pct: u32,
    pub attack_speed_pct: u32,
    pub move_speed_pct: u32,
    pub lifesteal_pct: u32,
    pub cdr_pct: u32,
    pub gale_2pc: bool,
    pub gale_3pc: bool,
    pub warden_2pc: bool,
    pub warden_3pc: bool,
    pub arcanist_2pc: bool,
    pub arcanist_3pc: bool,
}

pub fn compute_hero_stats(equipped: &[&EquipmentItem]) -> HeroCombatStats {
    let mut stats = HeroCombatStats {
        attack: 12,
        max_hp: 120,
        armor: 2,
        crit_rate_pct: 8,
        crit_dmg_pct: 150,
        attack_speed_pct: 100,
        move_speed_pct: 100,
        lifesteal_pct: 0,
        cdr_pct: 0,
        ..Default::default()
    };

    let mut gale_cnt = 0u8;
    let mut warden_cnt = 0u8;
    let mut arcanist_cnt = 0u8;

    for item in equipped {
        let mult = item.rarity.stat_multiplier_pct();
        stats.attack += (item.base_atk * mult) / 100;
        stats.max_hp += (item.base_hp * mult) / 100;
        stats.armor += (item.base_armor * mult) / 100;

        match item.set {
            ArmorSet::GaleRanger => gale_cnt += 1,
            ArmorSet::CrystalWarden => warden_cnt += 1,
            ArmorSet::PrismArcanist => arcanist_cnt += 1,
            ArmorSet::None => {}
        }

        for af in &item.affixes {
            match af.kind {
                AffixKind::AttackFlat => stats.attack += af.value,
                AffixKind::CritRatePct => stats.crit_rate_pct += af.value,
                AffixKind::CritDmgPct => stats.crit_dmg_pct += af.value,
                AffixKind::AttackSpeedPct => stats.attack_speed_pct += af.value,
                AffixKind::MoveSpeedPct => stats.move_speed_pct += af.value,
                AffixKind::MaxHpFlat => stats.max_hp += af.value,
                AffixKind::ArmorFlat => stats.armor += af.value,
                AffixKind::LifestealPct => stats.lifesteal_pct += af.value,
                AffixKind::CooldownReductionPct => stats.cdr_pct += af.value,
            }
        }
    }

    if gale_cnt >= 2 {
        stats.gale_2pc = true;
        stats.move_speed_pct += 15;
    }
    if gale_cnt >= 3 {
        stats.gale_3pc = true;
    }
    if warden_cnt >= 2 {
        stats.warden_2pc = true;
        stats.max_hp += 45;
        stats.armor += 12;
    }
    if warden_cnt >= 3 {
        stats.warden_3pc = true;
    }
    if arcanist_cnt >= 2 {
        stats.arcanist_2pc = true;
        stats.cdr_pct += 25;
    }
    if arcanist_cnt >= 3 {
        stats.arcanist_3pc = true;
    }

    stats.crit_rate_pct = stats.crit_rate_pct.min(100);
    stats.cdr_pct = stats.cdr_pct.min(60);
    stats
}

/// Deterministic Light-Forge rarity roller:
/// - `Unpowered`: Common..Rare only
/// - `Running`: Uncommon..Epic
/// - `Overclocked` (High Pure Optical Power >= 60): Guaranteed Rare+, 3x Epic/Relic odds!
pub fn roll_forged_rarity(forge_status: PowerStatus, seed: u64) -> Rarity {
    let roll = (seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407) >> 32) % 100;
    match forge_status {
        PowerStatus::Unpowered => {
            if roll < 65 { Rarity::Common }
            else if roll < 92 { Rarity::Uncommon }
            else { Rarity::Rare }
        }
        PowerStatus::Running => {
            if roll < 40 { Rarity::Uncommon }
            else if roll < 82 { Rarity::Rare }
            else if roll < 97 { Rarity::Epic }
            else { Rarity::Relic }
        }
        PowerStatus::Overclocked => {
            if roll < 38 { Rarity::Rare }
            else if roll < 78 { Rarity::Epic }
            else { Rarity::Relic }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn set_bonuses_and_affixes_aggregate_deterministically() {
        let sword = EquipmentItem {
            id: 1,
            name: "星耀流光太刀".into(),
            slot: EquipSlot::MainWeapon,
            weapon_kind: Some(WeaponKind::Katana),
            rarity: Rarity::Relic,
            set: ArmorSet::None,
            base_atk: 25,
            base_hp: 0,
            base_armor: 0,
            affixes: vec![
                Affix { kind: AffixKind::AttackFlat, value: 15 },
                Affix { kind: AffixKind::CritRatePct, value: 12 },
            ],
            light_core_mask: 1,
        };
        let helm = EquipmentItem {
            id: 2, name: "晶钢头盔".into(), slot: EquipSlot::Helmet, weapon_kind: None,
            rarity: Rarity::Rare, set: ArmorSet::CrystalWarden, base_atk: 0, base_hp: 20, base_armor: 5,
            affixes: vec![], light_core_mask: 0,
        };
        let chest = EquipmentItem {
            id: 3, name: "晶钢胸甲".into(), slot: EquipSlot::Chestplate, weapon_kind: None,
            rarity: Rarity::Rare, set: ArmorSet::CrystalWarden, base_atk: 0, base_hp: 30, base_armor: 8,
            affixes: vec![], light_core_mask: 0,
        };
        let boots = EquipmentItem {
            id: 4, name: "晶钢战靴".into(), slot: EquipSlot::Boots, weapon_kind: None,
            rarity: Rarity::Rare, set: ArmorSet::CrystalWarden, base_atk: 0, base_hp: 15, base_armor: 4,
            affixes: vec![], light_core_mask: 0,
        };

        let stats = compute_hero_stats(&[&sword, &helm, &chest, &boots]);
        assert!(stats.warden_2pc);
        assert!(stats.warden_3pc);
        // Base 12 + Relic 25*2 + Affix 15 = 77
        assert_eq!(stats.attack, 77);
        assert_eq!(stats.crit_rate_pct, 20);
        // Base 120 + (20+30+15)*1.38 rounded per item (27+41+20=88) + 45 set bonus = 253
        assert_eq!(stats.max_hp, 253);
    }

    #[test]
    fn overclocked_light_forge_guarantees_rare_or_better() {
        for seed in 0..200u64 {
            let r = roll_forged_rarity(PowerStatus::Overclocked, seed);
            assert!(r >= Rarity::Rare);
        }
    }
}
