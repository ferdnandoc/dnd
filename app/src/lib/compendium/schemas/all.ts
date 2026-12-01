// Importing this file registers every category schema (each category file calls
// `registerKind`). The typed kinds (monster, spell, item) register themselves in
// `registry.ts`. Category files are added here as they are created.
import '../registry'
import './class'
import './subclass'
import './species'
import './background'
import './feat'
import './character-option'
import './class-option'
import './language'
