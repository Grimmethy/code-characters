# Code characters

Characters made from code instead of being sculpted. You write a short recipe, and out comes a 3D model with bones that can stand, run and jump.

![Five characters from the same code](docs/cast.jpg)

All five come from the same program. Only the recipe is different: skin, hair, curls, hat, outfit, what they carry, how tall they are. A recipe is about 500 characters of text, and the finished game model is about 1 MB.

## Try it

You need Python 3 and NumPy (`pip install -r requirements.txt`).

```bash
python -m code_characters                      # builds every character
python -m http.server 8000 -d viewer           # then open http://localhost:8000
```

In the viewer you can pick a character, run around and jump, look from every side, and read the code that made it. On a computer: arrow keys and space. On a phone: the stick and the button.

## Make your own

Copy a file in `characters/`, change some settings, and build it:

```bash
python -m code_characters my-gnome
```

Anything you leave out keeps its standard value. The full list is `BASE` at the top of [`character.py`](code_characters/character.py). A setting that does not exist is refused, so typing mistakes show at once.

## Use it in a game

Each character is one `.glb` file with a skeleton of 19 bones and three movements: `idle`, `run` and `jump`. The format is glTF 2.0, which Godot, Blender and most engines read. The feet do not slide when the character moves 1.03 m for each second of `run` (times its `tall` setting).

So far it has only been tested in the viewer here, not yet inside an engine.

## How it works

| File | What it does |
|---|---|
| [`shapes.py`](code_characters/shapes.py) | The building blocks: lumps, tubes, turned shapes, rings |
| [`character.py`](code_characters/character.py) | Turns a recipe into a figure, piece by piece |
| [`rig.py`](code_characters/rig.py) | The bones and the movements. A run is a table of where the foot is; the knees follow by geometry |
| [`glb.py`](code_characters/glb.py) | Writes the game file |
| [`viewer/`](viewer) | The page, with no libraries |

Tests: `python -m unittest tests.test_characters`

![Hooble](docs/hooble.jpg)

The two pictures were drawn with [cadforge](https://github.com/Grimmethy/cadforge), our own open-source drawing tool.

MIT licence.
