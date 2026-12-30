# Code characters

Characters made from code instead of being sculpted. You write a short recipe, and out comes a 3D model with bones that can run, jump, fight and fall over.

![Five characters from the same code](docs/cast.jpg)

All five gnomes come from the same program. Only the recipe is different: skin, hair, curls, hat, outfit, what they carry, how tall they are. A recipe is about 500 characters of text, and the finished game model is about 1 MB.

## Try it

You need Python 3 and NumPy (`pip install -r requirements.txt`).

```bash
python -m code_characters                      # builds every character
python serve.py 8000                            # then open http://localhost:8000
```

In the viewer you can pick a character, run around an arena, fight goblins, look from every side, and read the code that made it. On a computer, click the scene to play. On a phone, hold it sideways and use the stick and the buttons.

## The shop

![The shop, and some of the weapons and armour](docs/shop.jpg)

A new character has 125 gold, the average of a fighter's 5d4 x 10. The shop sells all 37 weapons of the open rules, a shield, twelve suits of armour (four cost more than you start with) and healing potions, at the prices in the rules. What you give back is worth what you paid. Weapons do what the rules say: two hands, versatile, finesse, heavy, loading and range all count. Bows, crossbows, slings and darts shoot, and a net holds a goblin still. Ammunition is not counted yet. Prices and rules are in `viewer/shop.mjs`, the models in `code_characters/weapons.py`.

Weapon, armour and price data: System Reference Document 5.1 by Wizards of the Coast LLC, licensed under [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/legalcode).

You can carry as many weapons as your gold allows and change in the arena: the button above Jump, or X (1 to 9 pick one, 0 is your bare fists). Fists always work.

## Class outfits, and a hovel you can break

![Twelve class outfits, and the hovel falling apart](docs/classes.jpg)

Under Clothes there is an outfit for each of the twelve classes of the open rules, on every race, with its own colour, hem and hat. They are only for looks: anybody can wear any of them and use everything. The models are in `code_characters/classes.py`.

The goblin hovel has 27 hit points and armour class 11, a big sturdy thing in the open rules. It comes apart in eight pieces, and an angry goblin runs out when you hit it. Once it is down no more goblins come; *Arena, New layout* or entering again puts up a new one. The rules are in `viewer/hut.mjs`.

**A character for one person:** put `{"character": ["login"]}` in `~/.config/code-characters/owned.json` and share the game with `tailscale serve`. `serve.py` then gives that model and its card only to that login; everybody else gets neither.

**On your phone's home screen:** serve `viewer/` from an `https` address, open it in Chrome and choose *Add to Home screen*. It then opens full screen and sideways, like an app. Characters are kept per address; to take them to a new one, open the old address with `?to=https://the-new-one/index.html` and press the button.

## Make your own

Copy a file in `characters/`, change some settings, and build it:

```bash
python -m code_characters my-gnome
```

Anything you leave out keeps its standard value. The full list is `BASE` at the top of [`character.py`](code_characters/character.py) (gnomes) or [`goblin.py`](code_characters/goblin.py) (goblins). A setting that does not exist is refused, so typing mistakes show at once.

## Make a person

![Nine people, one of each race](docs/people.jpg)

The viewer opens with ten empty places. Pick one and make a commoner: human, elf, half-elf, dwarf, halfling, gnome, half-orc, tiefling or dragonborn. They start with plain clothes and bare hands.

![Making a dwarf](docs/workshop.jpg)

* **Body:** ten sliders, such as height, build, belly, shoulders, legs and nose.
* **Looks and clothes:** hair, beard, horns or crest, and several choices each for top, bottoms, shoes, belt and hat.
* **Colours:** three sliders each for skin, hair, eyes and every garment.

A character is saved when you enter the arena and is there next time. It is kept in that browser only, so a phone and a computer each have their own ten.

Every head, hairstyle and garment is one small model on the same bones, coloured only light and dark. The page dyes the pieces and one function moves every point to fit the body, so clothes fit everybody. To add a garment, write one function in [`people.py`](code_characters/people.py) and add its name to the list in [`people.mjs`](viewer/people.mjs). To open the ready-made characters straight away, add `?character=hooble` to the address.

## The arena

![The farmyard, the goblin hovel, and the arena from above](docs/arena.jpg)

You start in a fenced farmyard in the middle of a round arena of hex tiles. Three steps from the wall, on a random side, stands a goblin hovel; the gate of the farm faces it and its smoke shows the way. A few goblins come out by themselves and stay near it until they see you.

Press **Arena** to try other sizes, hills, bare ground and trees, or a new layout. You see it from above while you change it, and the page remembers it. Big arenas are heavier to draw: about 200,000 triangles at 14 tiles, 570,000 at 30.

The recipe follows the arena of [Elementals](https://github.com/Grimmethy/Elementals): a farmstead of ten tiles, a stone wall on the last ring, rolling levels. The gate and the hovel's place are new. The map, the heights, who can walk where and the way round a fence come from a small Rust library built on [hexgrid](https://github.com/Grimmethy/hexgrid) ([`arena.wasm`](viewer/arena.wasm), 63 kB); [`arena.mjs`](viewer/arena.mjs) turns that into things to draw, and [`places.py`](code_characters/places.py) models the house, the hovel and everything else.

## Goblins: made of swappable parts

![Five goblins](docs/goblins.jpg)

A goblin is a set of parts: head, nose, two ears, eyes, mouth, hat, hair, body, outfit, two feet, pack and something to hold. Every part fits every other part, and swapping one leaves the rest alone. Nothing on them is straight.

![The same goblin with other heads](docs/goblin-swap.jpg)

```json
{"kind": "goblin", "name": "Grubb", "seed": 5, "head": "pear", "nose": "potato", "ears": ["bat", "floppy"], "hat": "pot"}
```

What a recipe leaves out is drawn from its `seed`, so any number is a goblin. In the arena they come out of the hovel by themselves. Twelve are built for that; `python -m code_characters --goblins 40` builds more.

To add a part, write one function in [`goblin.py`](code_characters/goblin.py) with `@part("hat")` above it. Its name is then a choice for every goblin.

## Pick a fight

![Hooble meets goblins](docs/fight.jpg)

| | Computer | Phone, held sideways |
|---|---|---|
| Look, and turn | move the mouse | drag the picture |
| Walk | W A S D or the arrow keys | the stick |
| Swing | left button, hold for a heavy one | Swing, hold for a heavy one |
| Shoot | hold the left button to draw, move the mouse to aim, let go | hold Shoot, lean the same thumb to turn (further is faster, the middle holds still), let go |
| Guard | hold the right button | hold Block |
| Choose the side | the way the mouse last went: right, left or up | the way you last dragged, or flick the button |
| Look around without turning | hold Alt | |
| Kick, dodge | F, Shift | Kick, Dodge |
| Jump, True Strike, call a goblin | space, E, G | the buttons |

Esc gives the mouse back. You always face where the camera looks, so keep your attacker in view: a guard does nothing behind your back.

- The swing decides whether you touch the goblin: the page follows the mace along its real path. The dice decide whether the blow is clean or glancing. A touch always costs at least 1 hit point.
- **Goblins block.** They see the swing coming and put up a guard on the left, the right or above. The matching guard stops any swing, heavy ones too, so try another side.
- **Kick** a goblin that hides behind its guard. It hardly hurts, but the guard flies open and your next swing rolls two dice.
- **Parry:** the red mark flares just before a goblin swings. Put up the matching guard then, not earlier, and the goblin is wide open.
- **Dodge** hops the way you are walking, or straight back. A goblin cannot turn once it swings.
- **Breath** (the yellow bar) pays for swings, kicks and dodges. Your guard holds even without it. Goblins tire too: after a few blocked blows they cannot lift their weapon.
- Timing and movement count. Running in hits harder, backing away hits softer.
- A banner flies out with the result: Bonk!, Clang! for a metal hat, Tap! for a glancing blow, Clack! for a block, Whiff! for a miss.
- **True Strike** (E) is a switch. While it is on, every swing or shot takes a little mana (the blue bar) as you let it go and uses your spellcasting modifier instead of the weapon's own, to hit and for damage. Until characters have a class, that is the best of intelligence, wisdom and charisma. Mana comes back by itself; without enough of it a swing is an ordinary one.
- **The word is in the swing.** `Whack!` or `Swish!` is written along the path the weapon really takes, as it passes.
- **Sounds** are made in code (`viewer/sound.mjs`), with no recordings: footsteps as each foot lands, swooshes, hits, a clank when armour turns the blow, and goblins that chuckle or jeer when they see you and cry "oh no!" when they run. **Sound on** switches them off.

![The word Whack! written along the path of the swing](docs/swing.jpg)


**Bows and crossbows.** The shot goes where the circle is, and falls somewhere inside it. Nothing bends it towards a goblin.

![Drawing a bow, steady, tired, and a crossbow](docs/aim.jpg)

- **Bow:** the circle closes while you draw and turns gold when it is steady. Hold too long and your arms tire: it turns red, opens up and eats your breath. Let go early and the shot is weak and wild.
- **Crossbow:** steady almost at once, for as long as you like. After the shot it has to be loaded, at a slow walk, and a dodge starts the loading again.
- Walking and turning open the circle, the more the faster. Shots drop on the way, so aim a little high at something far off.
- Dexterity makes the circle smaller and quicker to settle; strength lets you hold a bow longer.
- On a phone the view slows down while the circle is over a goblin. That is all the help there is.

### Goblin archers

![A goblin archer about to shoot: the red ring says its aim is steady](docs/archer.jpg)

About one goblin in three comes out with a bow. It keeps its distance and aims by the same rules as you, with a crooked bow that is slower, weaker and less exact.

- A yellow ring closes round an archer while it draws, and turns red just before it lets go.
- Keep moving sideways and the arrow goes past. A guard turned towards the archer stops it; from behind it does not.
- Hit an archer while it draws and it loses the shot.

The rules are in [viewer/aim.mjs](viewer/aim.mjs), apart from the page, so that goblins and spells can use them too.
- Goblins flinch, run off waving their arms, and drop when their hit points are gone. They also attack: weapon up, run in, strike.
- **A red mark shows the side** a goblin's blow is coming from. Guard that side to stop it. The more perceptive your character is (Wisdom), the sooner you see the mark. At 0 hit points you fall over, and get up again after a moment.

![A goblin attacks, the red mark shows the side, and Hooble guards it](docs/guard.jpg)

- Click a goblin's name to see its scores.

![Hooble winds up from the right while Grubb guards with his fork](docs/block.jpg)

The dice follow the open fifth-edition rules: d20 plus bonus against armour class, 20 is always clean and doubles the damage dice, 1 is always glancing. The page shows every roll. Goblins start from the book's goblin and their parts change the numbers: a barrel body is stronger, a pot on the head is one point of armour. See [`stats.py`](code_characters/stats.py) and [`rules.mjs`](viewer/rules.mjs).

## Use it in a game

Each character is one `.glb` file with a skeleton of 19 bones and fifteen movements: `idle`, `run`, `jump`, `attack`, `attackL`, `attackH`, `blockR`, `blockL`, `blockH`, `cast`, `hurt`, `die`, `panic`, `kick` and `dodge`. The format is glTF 2.0, which Godot, Blender and most engines read. The feet do not slide when the character moves 1.03 m for each second of `run` (times its `tall` setting).

So far it has only been tested in the viewer here, not yet inside an engine.

## How it works

| File | What it does |
|---|---|
| [`shapes.py`](code_characters/shapes.py) | The building blocks: lumps, tubes, turned shapes, rings |
| [`character.py`](code_characters/character.py) | Turns a recipe into a figure, piece by piece |
| [`goblin.py`](code_characters/goblin.py) | The goblin parts and how they go together |
| [`rig.py`](code_characters/rig.py) | The bones and the movements. A run is a table of where the foot is; the knees follow by geometry |
| [`stats.py`](code_characters/stats.py) | Scores, hit points and armour for the dice |
| [`glb.py`](code_characters/glb.py) | Writes the game file |
| [`viewer/`](viewer) | The page, with no libraries |

Tests: `python -m unittest tests.test_characters tests.test_goblins` and `node --test tests/rules.test.mjs`

![Hooble](docs/hooble.jpg)

The pictures were drawn with [cadforge](https://github.com/Grimmethy/cadforge), our own open-source drawing tool.

MIT licence for the code.

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
