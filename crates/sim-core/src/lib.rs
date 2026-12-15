//! `sim-core` — Headless 3D Atomic Voxel & Light-Color Arcane Optics Simulation Core.
//!
//! Architecture:
//! - True 3D atomic voxel grid (Dirt, Grass, Stone, Wood, Glass, Terraria One-Way Platforms + Shapes).
//! - 3-Stage Optical Progression:
//!   1. Radiant Crystal Aura (ambient magical illumination directly driving nearby devices with falloff).
//!   2. Open-Air Focused Beams (air distance decay `-8/cell`, Glass pass-through `-2/cell`, Mirrors, Prisms).
//!   3. Late-Game Embedded WDM Optical Fiber (ultra-low-loss `-1`, invisible inside Dirt/Stone/Wood).
//! - Light x Color Physics:
//!   - White light splits total power evenly across R/G/B (universal for low-threshold devices).
//!   - Pure single-color or Prism-split beams deliver 100% power into one channel for Overclocking.
//!   - Additive Color Mixing (R+G=Yellow, G+B=Cyan, R+B=Purple) + per-device Color Filters.

use std::collections::{HashMap, VecDeque};

pub mod items;

/// Spectral channel bitmask (supports WDM multiplexing & additive RGB mixing).
pub mod spectrum {
    pub const NONE: u8 = 0;
    pub const RED: u8 = 1 << 0; // Flame / Thermal
    pub const GREEN: u8 = 1 << 1; // Life / Growth
    pub const BLUE: u8 = 1 << 2; // Frost / Shielding
    pub const ETHER: u8 = 1 << 3; // Arcane / Space
    pub const YELLOW: u8 = RED | GREEN;
    pub const CYAN: u8 = GREEN | BLUE;
    pub const PURPLE: u8 = RED | BLUE;
    pub const WHITE: u8 = RED | GREEN | BLUE;

    pub const CHANNELS: [u8; 4] = [RED, GREEN, BLUE, ETHER];
}

pub const AIR_DECAY_PER_CELL: u16 = 8;
pub const GLASS_DECAY_PER_CELL: u16 = 2;

/// Per-channel RGB optical intensity (enforces energy conservation for White vs Pure beams).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct RgbPower {
    pub r: u16,
    pub g: u16,
    pub b: u16,
}

impl RgbPower {
    /// Splits total `intensity` evenly across active RGB channels in `spec`.
    /// E.g., WHITE(90) -> (30, 30, 30), pure RED(90) -> (90, 0, 0), PURPLE(80) -> (40, 0, 40).
    pub fn from_spectrum(spec: u8, intensity: u16) -> Self {
        let count = ((spec & spectrum::RED) != 0) as u16
            + ((spec & spectrum::GREEN) != 0) as u16
            + ((spec & spectrum::BLUE) != 0) as u16;
        if count == 0 || intensity == 0 {
            return Self::default();
        }
        let share = intensity / count;
        Self {
            r: if (spec & spectrum::RED) != 0 { share } else { 0 },
            g: if (spec & spectrum::GREEN) != 0 { share } else { 0 },
            b: if (spec & spectrum::BLUE) != 0 { share } else { 0 },
        }
    }

    pub fn add(self, other: Self) -> Self {
        Self {
            r: self.r.saturating_add(other.r),
            g: self.g.saturating_add(other.g),
            b: self.b.saturating_add(other.b),
        }
    }

    pub fn total(self) -> u16 {
        self.r.saturating_add(self.g).saturating_add(self.b)
    }

    pub fn mask(self) -> u8 {
        let mut m = spectrum::NONE;
        if self.r > 0 { m |= spectrum::RED; }
        if self.g > 0 { m |= spectrum::GREEN; }
        if self.b > 0 { m |= spectrum::BLUE; }
        m
    }
}

/// Configurable target color channel on any optical machine / beacon.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ColorFilter {
    Any,
    Red,
    Green,
    Blue,
    Yellow, // R + G
    Cyan,   // G + B
    Purple, // R + B
    White,  // R + G + B
}

impl ColorFilter {
    /// Evaluates how much effective optical power a device receives under this filter.
    /// If `pure_only` is true, unwanted stray colors jam the device (returns 0).
    pub fn effective_power(self, rgb: RgbPower, pure_only: bool) -> u16 {
        match self {
            ColorFilter::Any => rgb.total(),
            ColorFilter::Red => {
                if pure_only && (rgb.g > 0 || rgb.b > 0) { 0 } else { rgb.r }
            }
            ColorFilter::Green => {
                if pure_only && (rgb.r > 0 || rgb.b > 0) { 0 } else { rgb.g }
            }
            ColorFilter::Blue => {
                if pure_only && (rgb.r > 0 || rgb.g > 0) { 0 } else { rgb.b }
            }
            ColorFilter::Yellow => {
                if pure_only && rgb.b > 0 {
                    0
                } else if rgb.r > 0 && rgb.g > 0 {
                    rgb.r.min(rgb.g).saturating_mul(2)
                } else {
                    0
                }
            }
            ColorFilter::Cyan => {
                if pure_only && rgb.r > 0 {
                    0
                } else if rgb.g > 0 && rgb.b > 0 {
                    rgb.g.min(rgb.b).saturating_mul(2)
                } else {
                    0
                }
            }
            ColorFilter::Purple => {
                if pure_only && rgb.g > 0 {
                    0
                } else if rgb.r > 0 && rgb.b > 0 {
                    rgb.r.min(rgb.b).saturating_mul(2)
                } else {
                    0
                }
            }
            ColorFilter::White => {
                if rgb.r > 0 && rgb.g > 0 && rgb.b > 0 {
                    rgb.r.min(rgb.g).min(rgb.b).saturating_mul(3)
                } else {
                    0
                }
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PowerStatus {
    Unpowered,
    Running,
    Overclocked,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DeviceEval {
    pub received_rgb: RgbPower,
    pub effective_power: u16,
    pub status: PowerStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Dir {
    North, // y - 1
    East,  // x + 1
    South, // y + 1
    West,  // x - 1
}

impl Dir {
    pub const ALL: [Dir; 4] = [Dir::North, Dir::East, Dir::South, Dir::West];

    pub fn delta(self) -> (isize, isize) {
        match self {
            Dir::North => (0, -1),
            Dir::East => (1, 0),
            Dir::South => (0, 1),
            Dir::West => (-1, 0),
        }
    }

    pub fn turn_left(self) -> Dir {
        match self {
            Dir::North => Dir::West,
            Dir::West => Dir::South,
            Dir::South => Dir::East,
            Dir::East => Dir::North,
        }
    }

    pub fn turn_right(self) -> Dir {
        match self {
            Dir::North => Dir::East,
            Dir::East => Dir::South,
            Dir::South => Dir::West,
            Dir::West => Dir::North,
        }
    }

    pub fn reflect_slash(self) -> Dir {
        match self {
            Dir::North => Dir::East,
            Dir::East => Dir::North,
            Dir::South => Dir::West,
            Dir::West => Dir::South,
        }
    }

    pub fn reflect_backslash(self) -> Dir {
        match self {
            Dir::North => Dir::West,
            Dir::West => Dir::North,
            Dir::South => Dir::East,
            Dir::East => Dir::South,
        }
    }

    pub fn index(self) -> usize {
        match self {
            Dir::North => 0,
            Dir::East => 1,
            Dir::South => 2,
            Dir::West => 3,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Pos3 {
    pub x: usize,
    pub y: usize,
    pub z: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlockShape {
    FullCube,
    HalfSlab,
    Slope,
    Pillar,
    OneWayPlatform,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlockKind {
    Empty,
    Dirt,
    Grass,
    Stone,
    Wood,
    Glass,    // Solid for movement, transparent to open-air beams with low `-2` decay!
    Platform, // Terraria-style one-way walkable platform (transparent to beams)
    Wall,
    /// Ambient magical crystal that illuminates & drives nearby devices within `radius` (zero cables!).
    RadiantCrystal {
        spectrum: u8,
        aura_power: u16,
        radius: u8,
    },
    /// Focused optical beam emitter (supports optional open-air distance decay).
    Emitter {
        dir: Dir,
        spectrum: u8,
        intensity: u16,
    },
    MirrorSlash,
    MirrorBackslash,
    PrismSplitter,
    PhaseInverter,
    FiberCable,
    Lightwell,
    Resonator,
    /// Color-tuned optical machine/beacon with Running & Overclock thresholds.
    ColorDevice {
        filter: ColorFilter,
        min_power: u16,
        overclock_power: u16,
        pure_only: bool,
    },
    CrystalChip {
        chip_id: u32,
    },
}

impl BlockKind {
    pub fn is_solid_opaque(self) -> bool {
        matches!(
            self,
            BlockKind::Dirt | BlockKind::Grass | BlockKind::Stone | BlockKind::Wood | BlockKind::Wall
        )
    }

    pub fn is_one_way_platform(self) -> bool {
        matches!(self, BlockKind::Platform)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BeamSegment {
    pub from: Pos3,
    pub to: Pos3,
    pub dir: Dir,
    pub spectrum: u8,
    pub intensity: u16,
    pub phase: i8,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ResonatorState {
    pub active_spectrum: u8,
    pub total_power: u32,
    pub is_resonating: bool,
    pub had_cancellation: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WandSpellProfile {
    pub primary_spectrum: u8,
    pub base_damage: u32,
    pub projectile_count: u8,
    pub resonance_boost: bool,
    pub anti_phase_breaker: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChipBlueprint {
    pub id: u32,
    pub name: String,
    pub side_outputs: [(u8, u16, i8); 4],
    pub spell_profile: WandSpellProfile,
}

#[derive(Debug, Clone, Default)]
struct FiberNetwork {
    cells: Vec<Pos3>,
    exit_ports: Vec<(Pos3, Dir)>,
}

#[derive(Debug, Clone, Default)]
pub struct OpticalSolution {
    pub segments: Vec<BeamSegment>,
    pub fiber_spectra: HashMap<Pos3, u8>,
    pub resonators: HashMap<Pos3, ResonatorState>,
    pub devices: HashMap<Pos3, DeviceEval>,
}

pub struct WorldGrid {
    pub width: usize,
    pub height: usize,
    pub layers: usize,
    cells: Vec<BlockKind>,
    shapes: Vec<BlockShape>,
    embedded_fiber: Vec<bool>,
    dirty_topology: bool,
    fiber_networks: Vec<FiberNetwork>,
    cell_to_network: Vec<Option<usize>>,
    pub chip_registry: HashMap<u32, ChipBlueprint>,
    next_chip_id: u32,
    /// When true, open-air focused beams attenuate per cell (`AIR_DECAY_PER_CELL` / `GLASS_DECAY_PER_CELL`).
    pub enable_air_decay: bool,
}

impl WorldGrid {
    pub fn new(width: usize, height: usize, layers: usize) -> Self {
        let len = width * height * layers;
        Self {
            width,
            height,
            layers,
            cells: vec![BlockKind::Empty; len],
            shapes: vec![BlockShape::FullCube; len],
            embedded_fiber: vec![false; len],
            dirty_topology: true,
            fiber_networks: Vec::new(),
            cell_to_network: vec![None; len],
            chip_registry: HashMap::new(),
            next_chip_id: 1,
            enable_air_decay: false,
        }
    }

    pub fn with_air_decay(mut self, enabled: bool) -> Self {
        self.enable_air_decay = enabled;
        self
    }

    #[inline]
    fn idx(&self, p: Pos3) -> Option<usize> {
        if p.x < self.width && p.y < self.height && p.z < self.layers {
            Some((p.z * self.height + p.y) * self.width + p.x)
        } else {
            None
        }
    }

    pub fn get(&self, p: Pos3) -> BlockKind {
        self.idx(p).map(|i| self.cells[i]).unwrap_or(BlockKind::Wall)
    }

    pub fn get_shape(&self, p: Pos3) -> BlockShape {
        self.idx(p).map(|i| self.shapes[i]).unwrap_or(BlockShape::FullCube)
    }

    pub fn set(&mut self, p: Pos3, kind: BlockKind) {
        if let Some(i) = self.idx(p) {
            self.cells[i] = kind;
            self.shapes[i] = if kind.is_one_way_platform() {
                BlockShape::OneWayPlatform
            } else {
                BlockShape::FullCube
            };
            self.dirty_topology = true;
        }
    }

    pub fn set_with_shape(&mut self, p: Pos3, kind: BlockKind, shape: BlockShape) {
        if let Some(i) = self.idx(p) {
            self.cells[i] = kind;
            self.shapes[i] = shape;
            self.dirty_topology = true;
        }
    }

    pub fn set_embedded_fiber(&mut self, p: Pos3, enabled: bool) {
        if let Some(i) = self.idx(p) {
            self.embedded_fiber[i] = enabled;
            self.dirty_topology = true;
        }
    }

    pub fn has_fiber(&self, p: Pos3) -> bool {
        self.idx(p)
            .map(|i| self.embedded_fiber[i] || self.cells[i] == BlockKind::FiberCable)
            .unwrap_or(false)
    }

    fn step(&self, p: Pos3, dir: Dir) -> Option<Pos3> {
        let (dx, dy) = dir.delta();
        let nx = p.x as isize + dx;
        let ny = p.y as isize + dy;
        if nx >= 0 && ny >= 0 && (nx as usize) < self.width && (ny as usize) < self.height {
            Some(Pos3 {
                x: nx as usize,
                y: ny as usize,
                z: p.z,
            })
        } else {
            None
        }
    }

    pub fn rebuild_topology_if_dirty(&mut self) {
        if !self.dirty_topology {
            return;
        }
        self.fiber_networks.clear();
        self.cell_to_network.fill(None);

        let mut visited = vec![false; self.cells.len()];

        for z in 0..self.layers {
            for y in 0..self.height {
                for x in 0..self.width {
                    let start = Pos3 { x, y, z };
                    let start_idx = self.idx(start).unwrap();
                    if visited[start_idx] || !self.has_fiber(start) {
                        continue;
                    }

                    let net_id = self.fiber_networks.len();
                    let mut net = FiberNetwork::default();
                    let mut queue = VecDeque::new();
                    visited[start_idx] = true;
                    queue.push_back(start);

                    while let Some(cur) = queue.pop_front() {
                        let cur_idx = self.idx(cur).unwrap();
                        self.cell_to_network[cur_idx] = Some(net_id);
                        net.cells.push(cur);

                        for dir in Dir::ALL {
                            if let Some(nb) = self.step(cur, dir) {
                                let nb_idx = self.idx(nb).unwrap();
                                if self.has_fiber(nb) {
                                    if !visited[nb_idx] {
                                        visited[nb_idx] = true;
                                        queue.push_back(nb);
                                    }
                                } else if matches!(
                                    self.cells[nb_idx],
                                    BlockKind::Empty
                                        | BlockKind::Resonator
                                        | BlockKind::ColorDevice { .. }
                                        | BlockKind::MirrorSlash
                                        | BlockKind::MirrorBackslash
                                        | BlockKind::PrismSplitter
                                        | BlockKind::PhaseInverter
                                        | BlockKind::Lightwell
                                ) {
                                    net.exit_ports.push((cur, dir));
                                }
                            }
                        }

                        for dz in [-1isize, 1isize] {
                            let nz = cur.z as isize + dz;
                            if nz >= 0 && (nz as usize) < self.layers {
                                let nb = Pos3 {
                                    x: cur.x,
                                    y: cur.y,
                                    z: nz as usize,
                                };
                                let nb_idx = self.idx(nb).unwrap();
                                if self.has_fiber(nb) && !visited[nb_idx] {
                                    visited[nb_idx] = true;
                                    queue.push_back(nb);
                                }
                            }
                        }
                    }

                    self.fiber_networks.push(net);
                }
            }
        }

        self.dirty_topology = false;
    }

    pub fn solve_optics(&mut self) -> OpticalSolution {
        self.rebuild_topology_if_dirty();

        let mut solution = OpticalSolution::default();
        let mut ray_queue: VecDeque<(Pos3, Dir, u8, u16, i8, u16)> = VecDeque::new();
        let mut visited_rays: HashMap<(Pos3, Dir, u8, i8), u16> = HashMap::new();
        let mut resonator_inputs: HashMap<Pos3, [(u32, u32, u32); 4]> = HashMap::new();
        let mut device_rgb: HashMap<Pos3, RgbPower> = HashMap::new();
        let mut net_channels: Vec<[Option<(u16, i8)>; 4]> =
            vec![[None; 4]; self.fiber_networks.len()];

        // 1. Seed Emitters, Radiant Crystals (ambient aura), Crystal Chips, and collect ColorDevices
        let mut color_devices: Vec<(Pos3, ColorFilter, u16, u16, bool)> = Vec::new();
        let mut radiant_crystals: Vec<(Pos3, u8, u16, u8)> = Vec::new();

        for z in 0..self.layers {
            for y in 0..self.height {
                for x in 0..self.width {
                    let pos = Pos3 { x, y, z };
                    match self.get(pos) {
                        BlockKind::Emitter {
                            dir,
                            spectrum,
                            intensity,
                        } => {
                            if spectrum != spectrum::NONE && intensity > 0 {
                                if let Some(net_id) = self.cell_to_network[self.idx(pos).unwrap()] {
                                    Self::inject_into_fiber(
                                        &mut net_channels[net_id],
                                        spectrum,
                                        intensity,
                                        1,
                                    );
                                }
                                ray_queue.push_back((pos, dir, spectrum, intensity, 1, 0));
                            }
                        }
                        BlockKind::RadiantCrystal {
                            spectrum,
                            aura_power,
                            radius,
                        } => {
                            radiant_crystals.push((pos, spectrum, aura_power, radius));
                        }
                        BlockKind::ColorDevice {
                            filter,
                            min_power,
                            overclock_power,
                            pure_only,
                        } => {
                            color_devices.push((pos, filter, min_power, overclock_power, pure_only));
                        }
                        BlockKind::CrystalChip { chip_id } => {
                            if let Some(bp) = self.chip_registry.get(&chip_id) {
                                for dir in Dir::ALL {
                                    let (spec, inten, phase) = bp.side_outputs[dir.index()];
                                    if spec != spectrum::NONE && inten > 0 {
                                        ray_queue.push_back((pos, dir, spec, inten, phase, 0));
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }
        }

        // Apply Radiant Crystal Aura (Stage 1: Ambient magic light drives nearby devices with linear falloff!)
        for &(cpos, cspec, cpower, cradius) in &radiant_crystals {
            let r_max = cradius as usize;
            if r_max == 0 {
                continue;
            }
            for &(dpos, _, _, _, _) in &color_devices {
                let dist = cpos.x.abs_diff(dpos.x) + cpos.y.abs_diff(dpos.y) + cpos.z.abs_diff(dpos.z);
                if dist > 0 && dist <= r_max {
                    let falloff = ((r_max + 1 - dist) as u32 * cpower as u32) / (r_max as u32);
                    let aura_rgb = RgbPower::from_spectrum(cspec, falloff as u16);
                    let entry = device_rgb.entry(dpos).or_default();
                    *entry = entry.add(aura_rgb);
                }
            }
        }

        const MAX_DEPTH: u16 = 64;

        for _pass in 0..4 {
            while let Some((origin, dir, spec, start_intensity, phase, depth)) = ray_queue.pop_front() {
                if depth >= MAX_DEPTH || start_intensity == 0 || spec == spectrum::NONE {
                    continue;
                }
                let visit_key = (origin, dir, spec, phase);
                if visited_rays.get(&visit_key).copied().unwrap_or(0) >= start_intensity {
                    continue;
                }
                visited_rays.insert(visit_key, start_intensity);

                let mut cur = origin;
                let mut cur_intensity = start_intensity;

                while let Some(next) = self.step(cur, dir) {
                    let block = self.get(next);

                    if block.is_solid_opaque() {
                        solution.segments.push(BeamSegment {
                            from: origin,
                            to: next,
                            dir,
                            spectrum: spec,
                            intensity: cur_intensity,
                            phase,
                        });
                        if let Some(net_id) = self.cell_to_network[self.idx(next).unwrap()] {
                            Self::inject_into_fiber(
                                &mut net_channels[net_id],
                                spec,
                                cur_intensity,
                                phase,
                            );
                        }
                        break;
                    }

                    match block {
                        BlockKind::Empty | BlockKind::Platform => {
                            if self.enable_air_decay {
                                cur_intensity = cur_intensity.saturating_sub(AIR_DECAY_PER_CELL);
                                if cur_intensity == 0 {
                                    solution.segments.push(BeamSegment {
                                        from: origin,
                                        to: next,
                                        dir,
                                        spectrum: spec,
                                        intensity: 0,
                                        phase,
                                    });
                                    break;
                                }
                            }
                            if let Some(net_id) = self.cell_to_network[self.idx(next).unwrap()] {
                                Self::inject_into_fiber(
                                    &mut net_channels[net_id],
                                    spec,
                                    cur_intensity,
                                    phase,
                                );
                            }
                            cur = next;
                        }
                        BlockKind::Glass => {
                            // Glass is solid for players, transparent for beams with low `-2` decay!
                            if self.enable_air_decay {
                                cur_intensity = cur_intensity.saturating_sub(GLASS_DECAY_PER_CELL);
                                if cur_intensity == 0 {
                                    break;
                                }
                            }
                            cur = next;
                        }
                        BlockKind::ColorDevice { .. } => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            if phase >= 0 {
                                let rgb = RgbPower::from_spectrum(spec, cur_intensity);
                                let entry = device_rgb.entry(next).or_default();
                                *entry = entry.add(rgb);
                            }
                            break;
                        }
                        BlockKind::Emitter { .. }
                        | BlockKind::RadiantCrystal { .. }
                        | BlockKind::CrystalChip { .. } => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            break;
                        }
                        BlockKind::MirrorSlash => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            ray_queue.push_back((
                                next,
                                dir.reflect_slash(),
                                spec,
                                cur_intensity,
                                phase,
                                depth + 1,
                            ));
                            break;
                        }
                        BlockKind::MirrorBackslash => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            ray_queue.push_back((
                                next,
                                dir.reflect_backslash(),
                                spec,
                                cur_intensity,
                                phase,
                                depth + 1,
                            ));
                            break;
                        }
                        BlockKind::PrismSplitter => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            if spec == spectrum::WHITE {
                                // Conserves/purifies white into R, G, B beams
                                let split_inten = if self.enable_air_decay {
                                    (cur_intensity / 3).max(1)
                                } else {
                                    cur_intensity
                                };
                                ray_queue.push_back((next, dir, spectrum::RED, split_inten, phase, depth + 1));
                                ray_queue.push_back((
                                    next,
                                    dir.turn_left(),
                                    spectrum::GREEN,
                                    split_inten,
                                    phase,
                                    depth + 1,
                                ));
                                ray_queue.push_back((
                                    next,
                                    dir.turn_right(),
                                    spectrum::BLUE,
                                    split_inten,
                                    phase,
                                    depth + 1,
                                ));
                            } else {
                                ray_queue.push_back((next, dir, spec, cur_intensity, phase, depth + 1));
                            }
                            break;
                        }
                        BlockKind::PhaseInverter => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            ray_queue.push_back((next, dir, spec, cur_intensity, -phase, depth + 1));
                            break;
                        }
                        BlockKind::Lightwell => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            for target_z in 0..self.layers {
                                if target_z == next.z {
                                    continue;
                                }
                                let target = Pos3 {
                                    x: next.x,
                                    y: next.y,
                                    z: target_z,
                                };
                                if self.get(target) == BlockKind::Lightwell {
                                    ray_queue.push_back((
                                        target,
                                        dir,
                                        spec,
                                        cur_intensity,
                                        phase,
                                        depth + 1,
                                    ));
                                } else if let Some(net_id) =
                                    self.cell_to_network[self.idx(target).unwrap()]
                                {
                                    Self::inject_into_fiber(
                                        &mut net_channels[net_id],
                                        spec,
                                        cur_intensity,
                                        phase,
                                    );
                                }
                            }
                            break;
                        }
                        BlockKind::FiberCable => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            if let Some(net_id) = self.cell_to_network[self.idx(next).unwrap()] {
                                Self::inject_into_fiber(
                                    &mut net_channels[net_id],
                                    spec,
                                    cur_intensity,
                                    phase,
                                );
                            }
                            break;
                        }
                        BlockKind::Resonator => {
                            solution.segments.push(BeamSegment {
                                from: origin,
                                to: next,
                                dir,
                                spectrum: spec,
                                intensity: cur_intensity,
                                phase,
                            });
                            Self::record_resonator(
                                &mut resonator_inputs,
                                next,
                                spec,
                                cur_intensity,
                                phase,
                            );
                            break;
                        }
                        _ => break,
                    }

                    if self.step(cur, dir).is_none() {
                        solution.segments.push(BeamSegment {
                            from: origin,
                            to: cur,
                            dir,
                            spectrum: spec,
                            intensity: cur_intensity,
                            phase,
                        });
                        break;
                    }
                }
            }

            // Flush WDM Fiber networks
            let mut emitted_from_fiber = false;
            for (net_id, net) in self.fiber_networks.iter().enumerate() {
                let mut combined_mask = spectrum::NONE;
                for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                    if net_channels[net_id][ci].is_some() {
                        combined_mask |= ch;
                    }
                }
                if combined_mask == spectrum::NONE {
                    continue;
                }
                for &cell in &net.cells {
                    solution.fiber_spectra.insert(cell, combined_mask);
                    if self.get(cell) == BlockKind::Resonator {
                        for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                            if let Some((inten, ph)) = net_channels[net_id][ci] {
                                let key = (cell, Dir::North, ch, ph);
                                if !visited_rays.contains_key(&key) {
                                    visited_rays.insert(key, inten);
                                    Self::record_resonator(&mut resonator_inputs, cell, ch, inten, ph);
                                }
                            }
                        }
                    }
                    for dz in [-1isize, 1isize] {
                        let nz = cell.z as isize + dz;
                        if nz < 0 || (nz as usize) >= self.layers {
                            continue;
                        }
                        let vpos = Pos3 {
                            x: cell.x,
                            y: cell.y,
                            z: nz as usize,
                        };
                        match self.get(vpos) {
                            BlockKind::Lightwell => {
                                for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                                    if let Some((inten, ph)) = net_channels[net_id][ci] {
                                        for d in Dir::ALL {
                                            if !visited_rays.contains_key(&(vpos, d, ch, ph)) {
                                                ray_queue.push_back((vpos, d, ch, inten, ph, 1));
                                                emitted_from_fiber = true;
                                            }
                                        }
                                    }
                                }
                            }
                            BlockKind::Resonator => {
                                for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                                    if let Some((inten, ph)) = net_channels[net_id][ci] {
                                        let key = (vpos, Dir::North, ch, ph);
                                        if !visited_rays.contains_key(&key) {
                                            visited_rays.insert(key, inten);
                                            Self::record_resonator(
                                                &mut resonator_inputs,
                                                vpos,
                                                ch,
                                                inten,
                                                ph,
                                            );
                                        }
                                    }
                                }
                            }
                            BlockKind::ColorDevice { .. } => {
                                for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                                    if let Some((inten, ph)) = net_channels[net_id][ci] {
                                        if ph >= 0 {
                                            let key = (vpos, Dir::North, ch, ph);
                                            if !visited_rays.contains_key(&key) {
                                                visited_rays.insert(key, inten);
                                                let entry = device_rgb.entry(vpos).or_default();
                                                *entry = entry.add(RgbPower::from_spectrum(ch, inten));
                                            }
                                        }
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                }

                for &(port_cell, out_dir) in &net.exit_ports {
                    if let Some(target) = self.step(port_cell, out_dir) {
                        if matches!(self.get(target), BlockKind::Resonator | BlockKind::ColorDevice { .. }) {
                            for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                                if let Some((inten, ph)) = net_channels[net_id][ci] {
                                    if !visited_rays.contains_key(&(port_cell, out_dir, ch, ph)) {
                                        ray_queue.push_back((port_cell, out_dir, ch, inten, ph, 1));
                                        emitted_from_fiber = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if !emitted_from_fiber {
                break;
            }
        }

        // Evaluate Resonators
        for (pos, channels) in resonator_inputs {
            let mut state = ResonatorState::default();
            for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
                let (pos_cnt, neg_cnt, pos_power) = channels[ci];
                if pos_cnt > 0 && neg_cnt > 0 {
                    state.had_cancellation = true;
                    continue;
                }
                if pos_cnt >= 2 {
                    state.active_spectrum |= ch;
                    state.is_resonating = true;
                    state.total_power += (pos_power * 5) / 2;
                } else if pos_cnt == 1 {
                    state.active_spectrum |= ch;
                    state.total_power += pos_power;
                }
            }
            solution.resonators.insert(pos, state);
        }

        // Evaluate Color-Tuned Devices
        for (pos, filter, min_power, overclock_power, pure_only) in color_devices {
            let rgb = device_rgb.get(&pos).copied().unwrap_or_default();
            let eff = filter.effective_power(rgb, pure_only);
            let status = if eff >= overclock_power {
                PowerStatus::Overclocked
            } else if eff >= min_power {
                PowerStatus::Running
            } else {
                PowerStatus::Unpowered
            };
            solution.devices.insert(
                pos,
                DeviceEval {
                    received_rgb: rgb,
                    effective_power: eff,
                    status,
                },
            );
        }

        solution
    }

    fn record_resonator(
        resonator_inputs: &mut HashMap<Pos3, [(u32, u32, u32); 4]>,
        pos: Pos3,
        spec: u8,
        intensity: u16,
        phase: i8,
    ) {
        let entry = resonator_inputs.entry(pos).or_insert([(0, 0, 0); 4]);
        for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
            if (spec & ch) != 0 {
                if phase >= 0 {
                    entry[ci].0 += 1;
                    entry[ci].2 += intensity as u32;
                } else {
                    entry[ci].1 += 1;
                }
            }
        }
    }

    fn inject_into_fiber(
        channels: &mut [Option<(u16, i8)>; 4],
        spec: u8,
        intensity: u16,
        phase: i8,
    ) {
        for (ci, &ch) in spectrum::CHANNELS.iter().enumerate() {
            if (spec & ch) != 0 {
                let prev = channels[ci].map(|(i, _)| i).unwrap_or(0);
                if intensity >= prev {
                    channels[ci] = Some((intensity, phase));
                }
            }
        }
    }

    pub fn encapsulate_as_chip(&mut self, name: impl Into<String>) -> ChipBlueprint {
        let sol = self.solve_optics();
        let mut combined_spec = spectrum::NONE;
        let mut total_power: u32 = 0;
        let mut resonance_boost = false;
        let mut anti_phase_breaker = false;
        let mut distinct_channels: u8 = 0;

        for r in sol.resonators.values() {
            combined_spec |= r.active_spectrum;
            total_power += r.total_power;
            resonance_boost |= r.is_resonating;
            anti_phase_breaker |= r.had_cancellation;
        }

        if combined_spec == spectrum::NONE {
            for seg in &sol.segments {
                combined_spec |= seg.spectrum;
                total_power = total_power.max(seg.intensity as u32);
                if seg.phase < 0 {
                    anti_phase_breaker = true;
                }
            }
        }

        for &ch in &spectrum::CHANNELS {
            if (combined_spec & ch) != 0 {
                distinct_channels += 1;
            }
        }

        let out_intensity = (total_power.min(250) as u16).max(if combined_spec != 0 { 10 } else { 0 });
        let side_outputs = [
            (combined_spec, out_intensity, 1),
            (combined_spec, out_intensity, 1),
            (combined_spec, out_intensity, 1),
            (combined_spec, out_intensity, 1),
        ];

        let spell_profile = WandSpellProfile {
            primary_spectrum: combined_spec,
            base_damage: total_power.max(10),
            projectile_count: distinct_channels.clamp(1, 3),
            resonance_boost,
            anti_phase_breaker,
        };

        let id = self.next_chip_id;
        self.next_chip_id += 1;

        let bp = ChipBlueprint {
            id,
            name: name.into(),
            side_outputs,
            spell_profile,
        };
        self.chip_registry.insert(id, bp.clone());
        bp
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prism_splits_white_into_rgb() {
        let mut world = WorldGrid::new(9, 9, 3);
        world.set(
            Pos3 { x: 1, y: 4, z: 1 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::WHITE,
                intensity: 10,
            },
        );
        world.set(Pos3 { x: 4, y: 4, z: 1 }, BlockKind::PrismSplitter);
        world.set(Pos3 { x: 7, y: 4, z: 1 }, BlockKind::Resonator);
        world.set(Pos3 { x: 4, y: 1, z: 1 }, BlockKind::Resonator);
        world.set(Pos3 { x: 4, y: 7, z: 1 }, BlockKind::Resonator);

        let sol = world.solve_optics();
        assert_eq!(sol.resonators[&Pos3 { x: 7, y: 4, z: 1 }].active_spectrum, spectrum::RED);
        assert_eq!(sol.resonators[&Pos3 { x: 4, y: 1, z: 1 }].active_spectrum, spectrum::GREEN);
        assert_eq!(sol.resonators[&Pos3 { x: 4, y: 7, z: 1 }].active_spectrum, spectrum::BLUE);
    }

    #[test]
    fn anti_phase_cancels_same_frequency() {
        let mut world = WorldGrid::new(9, 9, 3);
        world.set(
            Pos3 { x: 1, y: 4, z: 1 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::RED,
                intensity: 10,
            },
        );
        world.set(
            Pos3 { x: 4, y: 1, z: 1 },
            BlockKind::Emitter {
                dir: Dir::South,
                spectrum: spectrum::RED,
                intensity: 10,
            },
        );
        world.set(Pos3 { x: 4, y: 2, z: 1 }, BlockKind::PhaseInverter);
        world.set(Pos3 { x: 4, y: 4, z: 1 }, BlockKind::Resonator);

        let sol = world.solve_optics();
        let res = &sol.resonators[&Pos3 { x: 4, y: 4, z: 1 }];
        assert!(res.had_cancellation);
        assert_eq!(res.active_spectrum, spectrum::NONE);
        assert_eq!(res.total_power, 0);
    }

    #[test]
    fn same_frequency_triggers_resonance_and_wdm_underground_fiber() {
        let mut world = WorldGrid::new(9, 9, 3);
        world.set(
            Pos3 { x: 1, y: 4, z: 1 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::BLUE,
                intensity: 10,
            },
        );
        world.set(
            Pos3 { x: 1, y: 2, z: 0 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::BLUE,
                intensity: 10,
            },
        );
        world.set(
            Pos3 { x: 2, y: 1, z: 0 },
            BlockKind::Emitter {
                dir: Dir::South,
                spectrum: spectrum::RED,
                intensity: 10,
            },
        );
        world.set(Pos3 { x: 2, y: 2, z: 0 }, BlockKind::FiberCable);
        world.set(Pos3 { x: 3, y: 2, z: 0 }, BlockKind::FiberCable);
        world.set(Pos3 { x: 4, y: 2, z: 0 }, BlockKind::FiberCable);
        world.set(Pos3 { x: 4, y: 2, z: 1 }, BlockKind::Lightwell);
        world.set(Pos3 { x: 4, y: 4, z: 1 }, BlockKind::Resonator);

        let sol = world.solve_optics();
        assert_eq!(
            sol.fiber_spectra[&Pos3 { x: 3, y: 2, z: 0 }],
            spectrum::RED | spectrum::BLUE
        );
        let res = &sol.resonators[&Pos3 { x: 4, y: 4, z: 1 }];
        assert!(res.is_resonating);
        assert_eq!(res.active_spectrum, spectrum::RED | spectrum::BLUE);
        assert_eq!(res.total_power, 60);
    }

    #[test]
    fn embedded_fiber_inside_solid_stone_and_wood_powers_second_floor_resonator() {
        let mut world = WorldGrid::new(8, 8, 4);
        for x in 1..=5 {
            world.set(Pos3 { x, y: 3, z: 0 }, BlockKind::Stone);
            world.set_embedded_fiber(Pos3 { x, y: 3, z: 0 }, true);
        }
        world.set_with_shape(Pos3 { x: 5, y: 3, z: 1 }, BlockKind::Wood, BlockShape::Pillar);
        world.set_embedded_fiber(Pos3 { x: 5, y: 3, z: 1 }, true);
        world.set(Pos3 { x: 5, y: 3, z: 2 }, BlockKind::Wood);
        world.set_embedded_fiber(Pos3 { x: 5, y: 3, z: 2 }, true);

        world.set(
            Pos3 { x: 1, y: 3, z: 1 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::RED | spectrum::ETHER,
                intensity: 15,
            },
        );
        world.set_embedded_fiber(Pos3 { x: 1, y: 3, z: 1 }, true);
        world.set(Pos3 { x: 5, y: 3, z: 3 }, BlockKind::Resonator);

        let sol = world.solve_optics();
        assert_eq!(
            sol.fiber_spectra[&Pos3 { x: 5, y: 3, z: 2 }],
            spectrum::RED | spectrum::ETHER
        );
        assert_eq!(sol.resonators[&Pos3 { x: 5, y: 3, z: 3 }].total_power, 30);
    }

    #[test]
    fn white_light_runs_basic_red_device_while_pure_red_overclocks_through_glass() {
        let mut world = WorldGrid::new(10, 6, 2).with_air_decay(true);

        // Row y=1: White beam (90) through 1 air cell -> arrives at 82 -> Red share = 27
        // Runs basic red device (min=20) but CANNOT overclock (overclock=60)!
        world.set(
            Pos3 { x: 1, y: 1, z: 0 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::WHITE,
                intensity: 90,
            },
        );
        world.set(
            Pos3 { x: 3, y: 1, z: 0 },
            BlockKind::ColorDevice {
                filter: ColorFilter::Red,
                min_power: 20,
                overclock_power: 60,
                pure_only: false,
            },
        );

        // Row y=3: Pure Red beam (90) passes through a Glass block (-2) + 1 air cell (-8) -> arrives at 80 -> Overclocks!
        world.set(
            Pos3 { x: 1, y: 3, z: 0 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::RED,
                intensity: 90,
            },
        );
        world.set(Pos3 { x: 2, y: 3, z: 0 }, BlockKind::Glass);
        world.set(
            Pos3 { x: 4, y: 3, z: 0 },
            BlockKind::ColorDevice {
                filter: ColorFilter::Red,
                min_power: 20,
                overclock_power: 60,
                pure_only: true,
            },
        );

        let sol = world.solve_optics();
        let white_dev = sol.devices[&Pos3 { x: 3, y: 1, z: 0 }];
        assert_eq!(white_dev.status, PowerStatus::Running);
        assert_eq!(white_dev.effective_power, 27);

        let pure_dev = sol.devices[&Pos3 { x: 4, y: 3, z: 0 }];
        assert_eq!(pure_dev.status, PowerStatus::Overclocked);
        assert_eq!(pure_dev.effective_power, 80);
    }

    #[test]
    fn additive_color_mixing_red_plus_blue_activates_purple_device() {
        let mut world = WorldGrid::new(8, 8, 2).with_air_decay(true);
        world.set(
            Pos3 { x: 1, y: 3, z: 0 },
            BlockKind::Emitter {
                dir: Dir::East,
                spectrum: spectrum::RED,
                intensity: 60,
            },
        );
        world.set(
            Pos3 { x: 3, y: 1, z: 0 },
            BlockKind::Emitter {
                dir: Dir::South,
                spectrum: spectrum::BLUE,
                intensity: 60,
            },
        );
        world.set(
            Pos3 { x: 3, y: 3, z: 0 },
            BlockKind::ColorDevice {
                filter: ColorFilter::Purple,
                min_power: 40,
                overclock_power: 90,
                pure_only: true,
            },
        );

        let sol = world.solve_optics();
        let purple = sol.devices[&Pos3 { x: 3, y: 3, z: 0 }];
        // Each travels 1 air cell (-8) -> R=52, B=52 -> Purple effective = 52*2 = 104 -> Overclocked!
        assert_eq!(purple.received_rgb, RgbPower { r: 52, g: 0, b: 52 });
        assert_eq!(purple.status, PowerStatus::Overclocked);
    }

    #[test]
    fn radiant_crystal_aura_drives_nearby_device_without_cables() {
        let mut world = WorldGrid::new(10, 6, 2);
        world.set(
            Pos3 { x: 2, y: 2, z: 0 },
            BlockKind::RadiantCrystal {
                spectrum: spectrum::GREEN,
                aura_power: 60,
                radius: 3,
            },
        );
        // Near device (dist = 2 <= 3) -> powered directly by crystal glow!
        world.set(
            Pos3 { x: 4, y: 2, z: 0 },
            BlockKind::ColorDevice {
                filter: ColorFilter::Green,
                min_power: 25,
                overclock_power: 75,
                pure_only: false,
            },
        );
        // Far device (dist = 5 > 3) -> unpowered!
        world.set(
            Pos3 { x: 7, y: 2, z: 0 },
            BlockKind::ColorDevice {
                filter: ColorFilter::Green,
                min_power: 25,
                overclock_power: 75,
                pure_only: false,
            },
        );

        let sol = world.solve_optics();
        assert_eq!(sol.devices[&Pos3 { x: 4, y: 2, z: 0 }].status, PowerStatus::Running);
        assert_eq!(sol.devices[&Pos3 { x: 7, y: 2, z: 0 }].status, PowerStatus::Unpowered);
    }
}
