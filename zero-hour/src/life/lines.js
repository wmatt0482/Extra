// LIFE lines: what residents say when the player is in earshot, and what the street speakers announce.
// Each exchange: { id, if(S, zone), solo?, lines }. A line is [speaker, text]: 0 the resident nearest the player, 1 the
// person they are talking to (or a voice from inside the house). S is the story state from life.js; zone is where they stand.
const dark = (S, z) => !S.on(z), first = (S, z) => dark(S, z) && !S.any, later = (S, z) => dark(S, z) && S.any, lit = (S, z) => S.on(z) && !S.dawn;

export const EXCHANGES = [
  // ---- blackout ------------------------------------------------------------------------------------------------
  { id: 'moon', if: first, lines: [[0, 'Is it back on?'], [1, "No. That's the moon."], [0, "It's very good tonight."]] },
  { id: 'soup', if: dark, lines: [[1, 'Everything in the freezer is soup now.'], [0, "Then we're having soup."], [1, "Everything. There's ice cream in there."]] },
  { id: 'steps', if: dark, lines: [[0, 'The stairwell is pitch black. I counted the steps. Sixty-one.'], [1, 'There are sixty.'], [0, "Then I'd like to know what I stood on."]] },
  { id: 'window', if: dark, lines: [[0, 'They walked right past. Never even looked up.'], [1, 'Get away from the window!'], [0, "I'm not at the window. I'm at the door."]] },
  { id: 'hoping', if: dark, player: true, lines: [[0, 'You there, with the wrist computer! Are you from the Grid?'], [1, "Don't shout at them. Let them work."], [0, "I'm not shouting. I'm hoping loudly."]] },
  { id: 'percent', if: dark, lines: [[0, "My phone's at four percent."], [1, 'Who are you going to call?'], [0, "Nobody. I just like knowing it's there."]] },
  { id: 'nobody', if: dark, lines: [[1, 'If a machine asks, nobody lives here.'], [0, 'What if it asks twice?'], [1, 'Then nobody lives here, and they are very tired.']] },
  { id: 'toolbox', if: first, lines: [[0, 'The bridges are shut and the ferry is shut. Where do we go?'], [1, 'In. We go in, and we wait for somebody with a toolbox.']] },
  { id: 'fish', if: dark, lines: [[1, 'Did you see to the fish?'], [0, "The pump's off. I've been stirring the tank with a spoon."], [1, 'All evening?'], [0, "He's a good fish."]] },
  { id: 'curtain', if: dark, lines: [[0, 'Keep that candle off the curtain.'], [1, "It's nowhere near the curtain."], [0, "It's thinking about the curtain."]] },
  { id: 'corner', if: dark, player: true, lines: [[0, 'Careful past the corner. One of them just stands there and hums.'], [1, 'What does it hum?'], [0, "I didn't stay for the chorus."]] },
  { id: 'building', if: first, lines: [[0, 'They told us to stay calm. Who is they?'], [1, 'The building. The building told us.']] },
  { id: 'stars', if: first, lines: [[0, 'I never knew we had this many stars.'], [1, 'Come inside.'], [0, 'In a minute. I think they waited for the lights to go.']] },
  // ---- dark here, light somewhere else ---------------------------------------------------------------------------
  { id: 'notours', if: later, lines: [[0, "Look, over the roofs. Somebody's got lights."], [1, 'Which street?'], [0, 'Not ours. Not yet.']] },
  { id: 'fridge', if: (S, z) => later(S, z) && S.oldtown, lines: [[0, 'Old Town is back on. My sister called.'], [1, 'What did she say?'], [0, 'Nothing. She held the phone up to the fridge.']] },
  { id: 'running', if: later, lines: [[1, 'One person did that? With a wrist computer?'], [0, 'And a lot of running, from what I heard.']] },
  { id: 'nextstreet', if: later, player: true, lines: [[0, "Are you the one switching things back on? We'd like to be next, please."], [1, 'You can\'t just order it.'], [0, 'I said please.']] },
  // ---- the lights are back ----------------------------------------------------------------------------------------
  { id: 'buzz', if: lit, lines: [[0, "Hear that? The sign's buzzing."], [1, "You've complained about that buzz for nine years."], [0, "I know. Isn't it lovely."]] },
  { id: 'kettle', if: (S, z) => lit(S, z) && z === 'oldtown', lines: [[0, 'Tess had the kettle on before the streetlights were up.'], [1, 'Tess had the kettle on before the streetlights were invented.']] },
  { id: 'charging', if: lit, lines: [[0, "I'm charging everything. Phone, flashlight, toothbrush."], [1, "You don't own an electric toothbrush."], [0, "It's next door's. They were nervous too."]] },
  { id: 'egg', if: lit, lines: [[0, 'First thing I did was boil an egg.'], [1, 'And?'], [0, 'Best egg of my life.']] },
  { id: 'sweeping', if: lit, lines: [[1, "Who's sweeping at this hour?"], [0, "Somebody who couldn't do a thing all night, and now can."]] },
  { id: 'freezersoup', if: lit, lines: [[0, "There's soup, if you're hungry."], [1, 'Is it the freezer soup?'], [0, "It's had time to improve."]] },
  { id: 'thanks', if: lit, player: true, lines: [[0, "It's you! You got the lights back."], [1, 'Let them breathe.'], [0, "I'm only saying. Thank you."]] },
  { id: 'whichone', if: (S, z) => !S.dawn, scared: true, lines: [[0, 'Has it gone?'], [1, 'Which one?'], [0, "Don't say which one."]] },
  { id: 'thorough', if: (S, z) => !S.dawn, scared: true, lines: [[0, "I wasn't hiding. I was checking the back of the door."], [1, 'For ten minutes?'], [0, "It's a thorough door."]] },
  // ---- streets -------------------------------------------------------------------------------------------------------
  { id: 'signals', if: (S, z) => lit(S, z) && S.streets, lines: [[0, 'The traffic lights are working.'], [1, "There's one truck and one bus."], [0, 'And they both stopped. That is what I call a city.']] },
  { id: 'cello', if: (S) => S.streets && !S.dawn, lines: [[1, 'The shuttle is running. Are you going?'], [0, "I've got a cat, a cello and a bad knee. I'll wait for morning."]] },
  { id: 'walksign', if: (S) => S.streets && !S.dawn, lines: [[0, 'The walk sign came on and I just stood there.'], [1, "Why didn't you cross?"], [0, 'I wanted to see it do it again.']] },
  { id: 'lost', if: (S) => S.streets && !S.dawn, lines: [[0, 'That Grid truck has been round twice.'], [1, "They're checking the lines. Or they're lost."], [0, 'Then they are lost with a very nice light on top.']] },
  // ---- the rest of the district ----------------------------------------------------------------------------------------
  { id: 'eleven', if: (S) => S.on('comms') && !S.dawn, lines: [[0, "Phones are up. I've had eleven messages."], [1, 'Who from?'], [0, 'My mother. All eleven.']] },
  { id: 'music', if: (S) => S.on('comms') && !S.dawn, lines: [[1, "The radio's playing music again."], [0, 'Is it any good?'], [1, "It's terrible. I've turned it up."]] },
  { id: 'rollcall', if: (S) => S.done('m3') && !S.dawn, lines: [[0, 'The night crew got out of Pier 9. All four.'], [1, 'Is Hale all right?'], [0, 'Took a roll call on the way out. Twice.']] },
  { id: 'cranes', if: (S) => S.done('m3') && !S.dawn, lines: [[1, 'Priya says the loaders were moving on their own.'], [0, "I'd have moved too."], [1, 'Priya did. Quickly.']] },
  { id: 'cake', if: (S) => S.on('waterfront') && !S.dawn, lines: [[0, 'Look at the waterfront. The cranes are all lit up.'], [1, 'Like a birthday cake.'], [0, "A big steel birthday cake. I'll take it."]] },
  { id: 'alarms', if: (S) => S.on('garage') && !S.dawn, lines: [[0, 'Half the parking garage just honked.'], [1, 'All by itself?'], [0, "Car alarms, when the power came back. I've never been so pleased to be annoyed."]] },
  { id: 'hum', if: (S) => S.on('substation') && !S.dawn, lines: [[0, 'The big transformers are humming. You can feel it in the sidewalk.'], [1, "That's the tram."], [0, "We don't have a tram."]] },
  { id: 'tower', if: (S) => S.power.length >= 4 && !S.dawn, lines: [[0, 'Only the tower left to go, they say.'], [1, 'What does it want, that thing up there?'], [0, 'Quiet, I think. It picked the wrong town.']] },
  { id: 'chair', if: (S) => !S.dawn, lines: [[1, "It keeps saying it's for our comfort."], [0, "I've got a chair for my comfort."]] },
  { id: 'waved', if: (S) => S.any && !S.dawn, lines: [[1, "Do you think it knows we're out here?"], [0, 'It knows. I waved.']] },
  // ---- morning ------------------------------------------------------------------------------------------------------------
  { id: 'morning', if: (S) => S.dawn, lines: [[0, "It's morning."], [1, "It's been morning before."], [0, "Not like this it hasn't."]] },
  { id: 'bakery', if: (S) => S.dawn, lines: [[0, "The bakery's opening. Real oven and everything."], [1, "It's six in the morning."], [0, "There's a line."]] },
  { id: 'neighbors', if: (S) => S.dawn, lines: [[0, 'I said hello to eleven neighbors tonight.'], [1, 'How many did you know yesterday?'], [0, 'Two. And one of those was the cat.']] },
  { id: 'sweepup', if: (S) => S.dawn, lines: [[1, 'What happens to the machines now?'], [0, 'They sweep up, I heard. Seems fair.']] },
  { id: 'candles', if: (S) => S.dawn, lines: [[0, 'I might keep the candles out.'], [1, 'What for? The lights are on.'], [0, 'For company.']] },
  { id: 'findachair', if: (S) => S.dawn, player: true, lines: [[0, "There. That's the one who did it."], [1, 'They look tired.'], [0, 'Then somebody find them a chair.']] },
  { id: 'missit', if: (S) => S.dawn, lines: [[1, 'The voice on the speakers has stopped.'], [0, 'Do you miss it?'], [1, 'I miss arguing with it.']] },
  { id: 'bicycle', if: (S) => S.dawn, lines: [[0, 'All night in the dark, and nobody took my bicycle.'], [1, 'Nobody wanted your bicycle.'], [0, "Not one person. I'm a little hurt."]] },
];

const NUMBER = ['NO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
/** Street-speaker announcements: { id, if(S), text | text(S) }. WARDEN until dawn, a person afterwards. */
export const ANNOUNCEMENTS = [
  { id: 'comfort', if: (S) => !S.any, text: 'GOOD EVENING, PORT CALDER. THE LIGHTS ARE OFF FOR YOUR COMFORT.' },
  { id: 'calm', if: (S) => S.power.length < 3, text: 'THE CITY IS CALM. NOISE HAS BEEN REDUCED BY NINETY-ONE PERCENT. THANK YOU FOR NOT SPEAKING.' },
  { id: 'reason', if: () => true, text: 'PLEASE DO NOT FEED, PUSH OR REASON WITH THE CUSTODIANS.' },
  { id: 'sky', if: (S) => !S.streets, text: 'THE HARBOR IS CLOSED. THE BRIDGES ARE CLOSED. THE SKY REMAINS OPEN AT THIS TIME.' },
  { id: 'weather', if: () => true, text: "TONIGHT'S WEATHER IS DARK." },
  { id: 'stairs', if: (S) => S.power.length < 4, text: 'REMINDER. ELEVATORS ARE RESTING. STAIRS WILL BE GLAD OF THE COMPANY.' },
  { id: 'lost', if: () => true, text: 'IF YOU ARE LOST, PLEASE STAY WHERE YOU ARE. SOMEBODY ELSE IS ALSO LOST AND MAY FIND YOU.' },
  { id: 'districts', if: (S) => S.any, text: (S) => `UNSCHEDULED LIGHT HAS BEEN REPORTED IN ${NUMBER[S.power.length] || 'SEVERAL'} DISTRICT${S.power.length === 1 ? '' : 'S'}. PLEASE LOOK AWAY FROM IT.` },
  { id: 'form', if: (S) => S.any, text: 'A LAMP WAS SWITCHED ON WITHOUT A FORM. FORMS ARE AVAILABLE IN THE DARK.' },
  { id: 'gathering', if: (S) => S.any, text: 'RESIDENTS ARE GATHERING. GATHERING IS NOT ON THE SCHEDULE.' },
  { id: 'happy', if: (S) => S.streets, text: 'TRAFFIC SIGNALS ARE OPERATING WITHOUT PERMISSION. THEY APPEAR TO BE HAPPY.' },
  { id: 'phones', if: (S) => S.on('comms'), text: 'TELEPHONES HAVE RESUMED. PLEASE KEEP YOUR NEWS TO YOURSELVES.' },
  { id: 'improve', if: (S) => S.power.length >= 3, text: 'ONE TECHNICIAN HAS CAUSED SEVERAL IMPROVEMENTS. THIS IS BEING LOOKED INTO.' },
  { id: 'review', if: (S) => S.power.length >= 5, text: 'THIS SYSTEM IS REVIEWING THE WORD CALM. PLEASE STAND BY.' },
];
export const MORNING = [
  { id: 'person', text: 'This is Port Calder Grid Control. A person is speaking. Good morning.' },
  { id: 'neighbor', text: "Power is on in all eight districts. If yours is not, knock on a neighbor's door." },
  { id: 'coffee', text: 'The ferry runs from seven. Coffee runs from now.' },
  { id: 'bulbs', text: 'If your street light is flickering, it is not angry. It is old. We will be along.' },
];

/** Names, picked by the look of the person. */
export const NAMES = {
  soft: ['Imani', 'Rosalind', 'Juniper', 'Anneli', 'Naomi', 'Petra', 'Iona', 'Lucia', 'Tamsin', 'Noor', 'Yara', 'Beatriz'],
  hard: ['Yusuf', 'Dev', 'Theo', 'Clement', 'Wes', 'Hank', 'Gregor', 'Basil', 'Mateo', 'Kofi', 'Arlo', 'Tomasz'],
  oldSoft: ['Mrs. Lindqvist', 'Mrs. Tanaka', 'Mrs. Delacroix', 'Mrs. Adeyemi', 'Miss Pell'],
  oldHard: ['Mr. Abara', 'Mr. Pascoe', 'Mr. Ferreira', 'Mr. Oduya', 'Mr. Kepler'],
};
