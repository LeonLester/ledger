import { getLang } from "../i18n";

/** Words and answers for the Learn screen. Every text is [English, Greek]. Terms with letters (RIR, e1RM) stay in Latin letters in Greek, as in the coach's guides. */
export type L = readonly [en: string, el: string];

/** The English or Greek text, by the language chosen in the app. */
export const tl = (l: L): string => (getLang() === "el" ? l[1] : l[0]);

export type TermGroup = "effort" | "progress" | "volume" | "training" | "strength";
export const GROUPS: { id: TermGroup; name: L }[] = [
  { id: "effort", name: ["Effort", "Προσπάθεια"] },
  { id: "progress", name: ["Progress", "Πρόοδος"] },
  { id: "volume", name: ["Volume and recovery", "Όγκος και αποκατάσταση"] },
  { id: "training", name: ["Training", "Προπόνηση"] },
  { id: "strength", name: ["Strength and records", "Δύναμη και ρεκόρ"] },
];

export interface Term { id: string; name: L; group: TermGroup; def: L; eg?: L; /** other words people search for */ also?: string }

export const TERMS: Term[] = [
  // effort
  { id: "rir", group: "effort", name: ["RIR (reps in reserve)", "RIR (επαναλήψεις στην εφεδρεία)"], also: "reserve left in the tank effort",
    def: ["How many more good reps you could have done when you stopped the set. RIR 2 means you stopped with 2 clean reps still possible. It is a guess, and it gets better with practice.", "Πόσες ακόμα καλές επαναλήψεις θα μπορούσες να κάνεις όταν σταμάτησες το σετ. RIR 2 σημαίνει ότι σταμάτησες ενώ μπορούσες να κάνεις άλλες 2 καθαρές επαναλήψεις. Είναι εκτίμηση και βελτιώνεται με την εξάσκηση."],
    eg: ["You do 10 reps and feel you had 3 more in you: that set was RIR 3. If the 10th rep was a grind and a 11th would have failed: RIR 0.", "Κάνεις 10 επαναλήψεις και νιώθεις ότι είχες άλλες 3: το σετ ήταν RIR 3. Αν η 10η ήταν αγώνας και η 11η θα αποτύγχανε: RIR 0."] },
  { id: "rpe", group: "effort", name: ["RPE (rate of perceived exertion)", "RPE (αντιληπτή προσπάθεια)"], also: "effort scale",
    def: ["The same idea as RIR on a 10-point scale: RPE = 10 minus RIR. RPE 8 is RIR 2, RPE 10 is no reps left. You can switch between the two in More, Training.", "Η ίδια ιδέα με το RIR σε κλίμακα 10: RPE = 10 μείον RIR. RPE 8 είναι RIR 2, RPE 10 σημαίνει καμία επανάληψη στην εφεδρεία. Αλλάζεις από το ένα στο άλλο στο Περισσότερα, Προπόνηση."] },
  { id: "failure", group: "effort", name: ["Failure", "Αστοχία"], also: "muscular failure fail",
    def: ["The point where you cannot finish another rep with good form. That is RIR 0. Most sets stop short of it, because the last reps cost a lot of recovery for little extra growth.", "Το σημείο όπου δεν μπορείς να ολοκληρώσεις άλλη επανάληψη με σωστή τεχνική. Είναι RIR 0. Τα περισσότερα σετ σταματούν πριν από αυτό, γιατί οι τελευταίες επαναλήψεις κοστίζουν πολλή αποκατάσταση για λίγο επιπλέον όφελος."] },
  { id: "rir-types", group: "effort", name: ["RIR type: Technique, Fatiguing, Isolation", "Τύπος RIR: Technique, Fatiguing, Isolation"],
    def: ["Each exercise has a type that sets how hard it should be at each point of a block. Technique lifts start far from failure (RIR 6) and finish at RIR 3. Fatiguing lifts go from RIR 4 to 1. Isolation lifts go from RIR 3 to 0. The plan shows the RIR to aim for on every set.", "Κάθε άσκηση έχει έναν τύπο που ορίζει πόσο σκληρή πρέπει να είναι σε κάθε σημείο του μπλοκ. Οι ασκήσεις Technique ξεκινούν μακριά από την αστοχία (RIR 6) και τελειώνουν σε RIR 3. Οι Fatiguing πάνε από RIR 4 σε 1. Οι Isolation από RIR 3 σε 0. Το πλάνο δείχνει το RIR στόχο για κάθε σετ."] },
  { id: "working-set", group: "effort", name: ["Working set", "Βασικό σετ"], also: "work set top set",
    def: ["A set at your real training weight and effort. Warm-up sets do not count toward your volume or your records.", "Σετ με το πραγματικό σου βάρος και την πραγματική προσπάθεια. Τα σετ προθέρμανσης δεν μετράνε στον όγκο ή στα ρεκόρ σου."] },
  { id: "warmup", group: "effort", name: ["Warm-up set", "Σετ προθέρμανσης"], also: "ramp",
    def: ["Lighter sets before the first working set that prepare the joints and the movement. They stay far from failure. The app builds a ramp from your working weight.", "Ελαφρύτερα σετ πριν το πρώτο βασικό σετ, που προετοιμάζουν τις αρθρώσεις και την κίνηση. Μένουν μακριά από την αστοχία. Η εφαρμογή χτίζει μια ράμπα από το βάρος εργασίας σου."] },
  // progress
  { id: "rep-range", group: "progress", name: ["Rep range", "Εύρος επαναλήψεων"], also: "6-12 prescribed",
    def: ["The reps your coach prescribes for a set, for example 6-12. The bottom is the least you should get at a weight. The top is the signal to go heavier.", "Οι επαναλήψεις που ορίζει ο προπονητής σου για ένα σετ, π.χ. 6-12. Το κάτω όριο είναι το λιγότερο που πρέπει να κάνεις με ένα βάρος. Το άνω όριο είναι το σήμα να ανέβεις βάρος."] },
  { id: "double", group: "progress", name: ["Double progression", "Διπλή πρόοδος"], also: "linear progression guide add reps then weight",
    def: ["Stay on the same weight and add reps session by session. When the first set reaches the top of the range, add the smallest weight step next session and start again near the bottom. Read the Progression tab for the full rule with examples.", "Μένεις στο ίδιο βάρος και προσθέτεις επαναλήψεις από προπόνηση σε προπόνηση. Όταν το πρώτο σετ φτάσει το άνω όριο, την επόμενη φορά ανεβάζεις το μικρότερο βήμα βάρους και ξεκινάς ξανά κοντά στο κάτω όριο. Δες την καρτέλα Πρόοδος για τον πλήρη κανόνα με παραδείγματα."] },
  { id: "overload", group: "progress", name: ["Progressive overload", "Προοδευτική υπερφόρτιση"], also: "get stronger beat last time",
    def: ["Asking a little more of the muscle over time: one more rep, a bit more weight, one more set. Beating last time, even by one rep on one set, is progress.", "Να ζητάς λίγο περισσότερο από τον μυ με τον καιρό: μία επανάληψη παραπάνω, λίγο περισσότερο βάρος, ένα σετ ακόμα. Το να ξεπεράσεις την προηγούμενη φορά, έστω κατά μία επανάληψη σε ένα σετ, είναι πρόοδος."] },
  { id: "increment", group: "progress", name: ["Increment", "Βήμα αύξησης"], also: "jump step weight",
    def: ["The smallest weight step you add when it is time to go heavier. About 2-5% of the current weight is a good size. Dumbbell and isolation lifts take the smallest steps, big machine lifts can take 2.5 kg.", "Το μικρότερο βήμα βάρους που προσθέτεις όταν είναι ώρα να ανεβείς. Περίπου 2-5% του τρέχοντος βάρους είναι καλό μέγεθος. Οι ασκήσεις με αλτήρες και απομόνωσης παίρνουν τα μικρότερα βήματα, οι μεγάλες σε μηχάνημα μπορούν να πάρουν 2,5 κιλά."] },
  { id: "microloading", group: "progress", name: ["Microloading", "Microloading"], also: "fractional plates magnet",
    def: ["Adding weight in very small pieces when even the smallest step is too big: a magnetic plate on a weight stack, or 0.25-1.25 kg plates on a bar. Example: 51.25 kg instead of jumping from 50 to 52.5.", "Προσθήκη βάρους σε πολύ μικρά κομμάτια όταν ακόμα και το μικρότερο βήμα είναι μεγάλο: μαγνητικός δίσκος στη στοίβα ή δίσκοι 0,25-1,25 κιλών στη μπάρα. Παράδειγμα: 51,25 κιλά αντί για άλμα από 50 σε 52,5."] },
  { id: "plateau", group: "progress", name: ["Plateau", "Στασιμότητα"], also: "stuck stall",
    def: ["Weeks with no new reps and no new weight. Check sleep, food and stress first, then tell your coach. A deload often fixes it.", "Εβδομάδες χωρίς νέες επαναλήψεις ή νέο βάρος. Έλεγξε πρώτα ύπνο, διατροφή και άγχος και μετά ενημέρωσε τον προπονητή σου. Συχνά το λύνει ένα deload."] },
  { id: "deload", group: "progress", name: ["Deload", "Deload"], also: "recovery week easy week",
    def: ["A planned easy week, usually the last of a block, with less load or fewer sets. It lets tiredness fade so you come back stronger. After it you resume from the weights you had reached before the deload.", "Μια προγραμματισμένη εύκολη εβδομάδα, συνήθως η τελευταία του μπλοκ, με λιγότερο φορτίο ή λιγότερα σετ. Αφήνει την κούραση να φύγει ώστε να γυρίσεις πιο δυνατός. Μετά συνεχίζεις από τα βάρη που είχες φτάσει πριν το deload."] },
  { id: "mesocycle", group: "progress", name: ["Mesocycle (block)", "Μεσοκύκλος (μπλοκ)"], also: "meso program phase",
    def: ["A training block of several weeks, for example 6, with one plan that builds week by week and often ends in a deload. Your coach builds it and you follow it in the Plan tab.", "Ένα μπλοκ προπόνησης αρκετών εβδομάδων, π.χ. 6, με ένα πλάνο που χτίζεται εβδομάδα με εβδομάδα και συχνά τελειώνει με deload. Το φτιάχνει ο προπονητής σου και το ακολουθείς στην καρτέλα Πλάνο."] },
  { id: "amrap", group: "progress", name: ["AMRAP", "AMRAP"], also: "as many reps as possible",
    def: ["As many reps as possible. You go to failure on that set and the reps you get set the next weight.", "Όσες περισσότερες επαναλήψεις μπορείς. Πας μέχρι αστοχία σε εκείνο το σετ και οι επαναλήψεις που θα κάνεις ορίζουν το επόμενο βάρος."] },
  // volume
  { id: "hard-set", group: "volume", name: ["Hard set", "Σκληρό σετ"], also: "effective set",
    def: ["A working set taken close enough to failure to grow the muscle, roughly RIR 4 or lower on a lift you do with good form. Volume is counted in hard sets.", "Ένα βασικό σετ που φτάνει αρκετά κοντά στην αστοχία ώστε να μεγαλώσει τον μυ, περίπου RIR 4 ή λιγότερο, με σωστή τεχνική. Ο όγκος μετριέται σε σκληρά σετ."] },
  { id: "volume", group: "volume", name: ["Volume", "Όγκος"], also: "sets per week",
    def: ["How many hard sets you do for a muscle in a week. The Progress tab compares it with the target for that week.", "Πόσα σκληρά σετ κάνεις για έναν μυ μέσα στην εβδομάδα. Η καρτέλα Πρόοδος το συγκρίνει με τον στόχο της εβδομάδας."] },
  { id: "mrv", group: "volume", name: ["MV, MEV, MAV, MRV (volume landmarks)", "MV, MEV, MAV, MRV (όρια όγκου)"], also: "maintenance minimum effective maximum recoverable",
    def: ["Reference points for weekly sets per muscle. MV: enough to keep what you have. MEV: the least that still builds muscle. MAV: the range that builds well. MRV: the most you can recover from. Above MRV you lose more than you gain, and the Volume view shows a red line there.", "Σημεία αναφοράς για εβδομαδιαία σετ ανά μυ. MV: αρκετά για να κρατήσεις ό,τι έχεις. MEV: το λιγότερο που χτίζει μυ. MAV: η περιοχή που χτίζει καλά. MRV: το περισσότερο από όσο αποκαθίστασαι. Πάνω από το MRV χάνεις περισσότερα από όσα κερδίζεις και η προβολή Όγκου δείχνει εκεί κόκκινη γραμμή."] },
  { id: "pump", group: "volume", name: ["Pump", "Pump"], also: "blood flow feedback",
    def: ["How full and worked the muscle felt during the session. You rate it Low, Good or Great after training. It is one of the three feedback answers the app uses to plan next week's sets.", "Πόσο γεμάτος και δουλεμένος ένιωσες τον μυ στην προπόνηση. Το βαθμολογείς Low, Good ή Great μετά την προπόνηση. Είναι μία από τις τρεις απαντήσεις που χρησιμοποιεί η εφαρμογή για να σχεδιάσει τα σετ της επόμενης εβδομάδας."] },
  { id: "workload", group: "volume", name: ["Workload", "Φόρτος"], also: "feedback too much",
    def: ["How hard the session felt overall for that muscle: Easy, Right or Too much. Too much stops the app from adding sets.", "Πόσο δύσκολη ένιωσες την προπόνηση για τον μυ: Easy, Right ή Too much. Το Too much εμποδίζει την εφαρμογή να προσθέσει σετ."] },
  { id: "soreness", group: "volume", name: ["Soreness", "Πόνος μυών (soreness)"], also: "doms",
    def: ["Muscle ache from earlier training. The next time you train a muscle the app asks how it felt after last time: never sore, healed early, healed just in time, or still sore. Healed early means you can do more. Still sore means do less. Joint pain or sharp pain is different: stop and tell your coach.", "Ο μυϊκός πόνος από προηγούμενη προπόνηση. Την επόμενη φορά που προπονείς έναν μυ, η εφαρμογή ρωτά πώς ήταν μετά την προηγούμενη φορά: καθόλου, πέρασε νωρίς, πέρασε ακριβώς στην ώρα ή πονάει ακόμα. Αν πέρασε νωρίς, μπορείς να κάνεις περισσότερα. Αν πονάει ακόμα, κάνε λιγότερα. Ο πόνος στις αρθρώσεις ή ο οξύς πόνος είναι άλλο θέμα: σταμάτα και πες το στον προπονητή σου."] },
  { id: "set-suggestions", group: "volume", name: ["Set suggestions", "Προτάσεις σετ"], also: "auto regulation autoregulation adjust sets",
    def: ["Pump, workload and soreness together tell the app whether to add a set, hold, or remove a set for a muscle next week. This is called auto-regulation: the plan bends to how you really recover. Your coach can see and change it.", "Το pump, ο φόρτος και ο πόνος μαζί λένε στην εφαρμογή αν θα προσθέσει σετ, θα κρατήσει ή θα αφαιρέσει σετ για έναν μυ την επόμενη εβδομάδα. Λέγεται αυτορρύθμιση: το πλάνο προσαρμόζεται στο πώς αποκαθίστασαι πραγματικά. Ο προπονητής σου τα βλέπει και μπορεί να τα αλλάξει."] },
  // training
  { id: "superset", group: "training", name: ["Superset (A1, A2)", "Σούπερσετ (A1, A2)"], also: "pair giant set",
    def: ["Two or more exercises done back to back, then a rest. They share a letter and a number: A1, A2. Do one set of A1, one set of A2, then rest, and repeat. A set can hold two exercises, A1.1 and A1.2: do A1.1, then A1.2, then A2.1, then A2.2. An exercise with fewer sets drops out of the later rounds.", "Δύο ή περισσότερες ασκήσεις η μία μετά την άλλη και μετά ξεκούραση. Μοιράζονται γράμμα και αριθμό: A1, A2. Κάνεις ένα σετ A1, ένα σετ A2, ξεκουράζεσαι και επαναλαμβάνεις. Ένα σετ μπορεί να έχει δύο ασκήσεις, A1.1 και A1.2: κάνεις A1.1, μετά A1.2, μετά A2.1, μετά A2.2. Μια άσκηση με λιγότερα σετ φεύγει από τους επόμενους γύρους."] },
  { id: "myo", group: "training", name: ["Myo-reps", "Myo-reps"], also: "myo reps mini sets cluster",
    def: ["One hard set followed by short mini-sets with a few seconds of rest. Written 12+4+3: 12 reps, rest, 4 reps, rest, 3 reps. The app counts the mini-sets toward your volume.", "Ένα σκληρό σετ και μετά μικρά σετ με λίγα δευτερόλεπτα ξεκούραση. Γράφεται 12+4+3: 12 επαναλήψεις, ξεκούραση, 4 επαναλήψεις, ξεκούραση, 3 επαναλήψεις. Η εφαρμογή μετρά τα μικρά σετ στον όγκο σου."] },
  { id: "rest", group: "training", name: ["Rest time", "Χρόνος ανάπαυσης"], also: "rest timer between sets",
    def: ["The pause between sets. Heavy compound lifts need 2-4 minutes, isolation lifts 1-2. Resting enough keeps your reps up. The timer starts when you finish a set.", "Η παύση ανάμεσα στα σετ. Οι βαριές σύνθετες ασκήσεις θέλουν 2-4 λεπτά, οι απομόνωσης 1-2. Η επαρκής ξεκούραση κρατά τις επαναλήψεις σου ψηλά. Το χρονόμετρο ξεκινά όταν ολοκληρώσεις ένα σετ."] },
  { id: "compound", group: "training", name: ["Compound and isolation", "Σύνθετη και απομόνωσης"], also: "multi joint single joint",
    def: ["A compound lift moves several joints and trains several muscles, like a squat or a row. An isolation lift moves one joint, like a curl or a pushdown.", "Μια σύνθετη άσκηση κινεί πολλές αρθρώσεις και δουλεύει πολλούς μύες, όπως το squat ή το κωπηλατικό. Μια άσκηση απομόνωσης κινεί μία άρθρωση, όπως το curl ή το pushdown."] },
  { id: "unilateral", group: "training", name: ["Unilateral (1A, 1L)", "Μονόπλευρη (1A, 1L)"], also: "single arm single leg one",
    def: ["One side at a time. 1A means one arm, 1L means one leg. Log the weight and reps for one side.", "Μία πλευρά τη φορά. Το 1A σημαίνει ένα χέρι, το 1L ένα πόδι. Καταγράφεις βάρος και επαναλήψεις για τη μία πλευρά."] },
  { id: "machines", group: "training", name: ["Pin-stack, plate-loaded, Smith", "Στοίβα, δίσκοι, Smith"], also: "machine cable stack",
    def: ["A pin-stack machine has a stack of weights and a pin you move: log the weight the stack shows. Plate-loaded machines and the Smith machine take plates: log the total weight. For the Smith machine, say in your notes if the bar weight counts.", "Το μηχάνημα με στοίβα έχει βάρη και ένα πείρο που μετακινείς: καταγράφεις το βάρος που δείχνει η στοίβα. Τα μηχανήματα με δίσκους και το Smith παίρνουν δίσκους: καταγράφεις το συνολικό βάρος. Στο Smith γράψε στις σημειώσεις αν μετράει το βάρος της μπάρας."] },
  { id: "split", group: "training", name: ["Split", "Split"], also: "upper lower push pull legs ppl full body",
    def: ["How the week is divided into sessions. Upper/Lower, Push/Pull/Legs and Full body are common splits. Your Plan tab shows yours.", "Πώς χωρίζεται η εβδομάδα σε προπονήσεις. Τα Upper/Lower, Push/Pull/Legs και Full body είναι συνηθισμένα. Η καρτέλα Πλάνο δείχνει το δικό σου."] },
  { id: "tempo", group: "training", name: ["Tempo and range of motion", "Ρυθμός και εύρος κίνησης"], also: "rom controlled reps",
    def: ["Do each rep under control: lower slowly, go through the full range your coach shows you, no bouncing. A rep that is cut short or thrown up does not count the same as a clean one.", "Κάνε κάθε επανάληψη με έλεγχο: κατέβα αργά, πήγαινε σε όλο το εύρος που σου δείχνει ο προπονητής, χωρίς αναπήδηση. Μια επανάληψη που κόβεται ή πετιέται δεν μετράει όπως μια καθαρή."] },
  // strength
  { id: "1rm", group: "strength", name: ["1RM (one rep max)", "1RM (μέγιστο μίας επανάληψης)"], also: "max one rep maximum",
    def: ["The heaviest weight you can lift once with good form. Most people never test it. The app estimates it from your normal sets instead.", "Το μεγαλύτερο βάρος που μπορείς να σηκώσεις μία φορά με σωστή τεχνική. Οι περισσότεροι δεν το δοκιμάζουν ποτέ. Η εφαρμογή το εκτιμά από τα κανονικά σου σετ."] },
  { id: "e1rm", group: "strength", name: ["e1RM (estimated 1RM)", "e1RM (εκτιμώμενο 1RM)"], also: "estimate calculator epley",
    def: ["A calculated 1RM from a set of any weight and reps, for example 100 kg for 8 reps predicts about 127 kg for 1. It lets you compare strength across rep ranges. The Rep max tool in Library does the maths for you.", "Ένα 1RM που υπολογίζεται από σετ με οποιοδήποτε βάρος και επαναλήψεις, π.χ. 100 κιλά για 8 επαναλήψεις δίνουν περίπου 127 κιλά για 1. Σου επιτρέπει να συγκρίνεις δύναμη σε διαφορετικά εύρη επαναλήψεων. Το εργαλείο Rep max στη Βιβλιοθήκη κάνει τον υπολογισμό."] },
  { id: "pr", group: "strength", name: ["PR (personal record)", "PR (προσωπικό ρεκόρ)"], also: "record weight pr rep pr",
    def: ["Your best so far. The app flags a weight PR (heaviest weight), a rep PR (most reps at a weight) and an e1RM PR (best estimated max) at the end of a session. A relative PR counts your bodyweight.", "Η καλύτερη επίδοσή σου μέχρι τώρα. Η εφαρμογή επισημαίνει ρεκόρ βάρους (το βαρύτερο βάρος), ρεκόρ επαναλήψεων (οι περισσότερες επαναλήψεις με ένα βάρος) και ρεκόρ e1RM (το καλύτερο εκτιμώμενο μέγιστο) στο τέλος της προπόνησης. Το σχετικό ρεκόρ λαμβάνει υπόψη το σωματικό σου βάρος."] },
  { id: "dots", group: "strength", name: ["DOTS", "DOTS"], also: "wilks ipf score total powerlifting",
    def: ["A score that compares strength between people of different bodyweight, from your squat, bench and deadlift total. Only useful if you follow a powerlifting program.", "Ένα σκορ που συγκρίνει τη δύναμη ανθρώπων με διαφορετικό σωματικό βάρος, από το σύνολο squat, bench και deadlift. Χρήσιμο μόνο αν ακολουθείς πρόγραμμα powerlifting."] },
  { id: "tm", group: "strength", name: ["Training max", "Training max"], also: "percent program 5/3/1",
    def: ["A working number a percentage program is based on, usually a bit under your true max, so the sets stay doable.", "Ένας αριθμός εργασίας στον οποίο βασίζεται ένα πρόγραμμα με ποσοστά, συνήθως λίγο κάτω από το πραγματικό σου μέγιστο, ώστε τα σετ να μένουν εφικτά."] },
];

/* ---------- FAQ ---------- */

export interface Faq { q: L; a: L }
export const FAQS: Faq[] = [
  { q: ["How do I judge RIR if I am not sure?", "Πώς καταλαβαίνω το RIR αν δεν είμαι σίγουρος;"],
    a: ["Ask: if someone offered me a prize for one more clean rep, could I do it? If yes for three more, it was RIR 3. A hard, slow last rep with the form still good is RIR 0-1. Everyone guesses too high at first. Your guess improves in about 3-4 weeks. A rough number is better than none: write it down and your coach will help you calibrate.", "Ρώτα τον εαυτό σου: αν μου έδιναν ένα βραβείο για μία ακόμα καθαρή επανάληψη, θα την έκανα; Αν θα έκανα άλλες τρεις, ήταν RIR 3. Μια δύσκολη, αργή τελευταία επανάληψη με σωστή ακόμα τεχνική είναι RIR 0-1. Στην αρχή όλοι υπερεκτιμούν. Η εκτίμησή σου βελτιώνεται σε 3-4 εβδομάδες. Ένας πρόχειρος αριθμός είναι καλύτερος από κανένας: γράψε τον και ο προπονητής σου θα σε βοηθήσει να τον βελτιώσεις."] },
  { q: ["Should I train to failure?", "Πρέπει να προπονούμαι μέχρι αστοχία;"],
    a: ["Not on most sets. Stay at the RIR the plan shows. Isolation lifts get close to failure at the end of a block. Never go to failure on a lift where a failed rep is unsafe, such as a squat, a bench press without a spotter, or a deadlift.", "Όχι στα περισσότερα σετ. Μένε στο RIR που δείχνει το πλάνο. Οι ασκήσεις απομόνωσης πλησιάζουν την αστοχία στο τέλος του μπλοκ. Ποτέ αστοχία σε άσκηση όπου μια αποτυχημένη επανάληψη είναι επικίνδυνη, όπως squat, πιέσεις πάγκου χωρίς βοηθό ή deadlift."] },
  { q: ["What weight do I start with?", "Με τι βάρος ξεκινάω;"],
    a: ["Pick a weight you can lift for the bottom of the rep range or a little above, with the RIR the plan shows. If you finish 14 reps, it was too light. If you cannot reach the bottom of the range, it was too heavy. Fix it on the next set. After the first session, the app shows last time's numbers and what to aim for.", "Διάλεξε βάρος που σηκώνεις για το κάτω όριο του εύρους ή λίγο πάνω, με το RIR που δείχνει το πλάνο. Αν κάνεις 14 επαναλήψεις, ήταν ελαφρύ. Αν δεν φτάνεις το κάτω όριο, ήταν βαρύ. Διόρθωσέ το στο επόμενο σετ. Μετά την πρώτη προπόνηση η εφαρμογή δείχνει τους αριθμούς της προηγούμενης φοράς και τον στόχο."] },
  { q: ["The first set hit the top of the range but the second did not. Do I go up in weight?", "Το πρώτο σετ έφτασε το άνω όριο αλλά το δεύτερο όχι. Ανεβάζω βάρος;"],
    a: ["Yes. Only the first set has to reach the top. The next sets are lower because you are tired, and 12, 9 is fine. If the first set is still under the top (11, 10), stay on the same weight and try to add a rep.", "Ναι. Μόνο το πρώτο σετ χρειάζεται να φτάσει στο άνω όριο. Τα επόμενα είναι χαμηλότερα λόγω κόπωσης και το 12, 9 είναι εντάξει. Αν το πρώτο σετ είναι ακόμα κάτω από το όριο (11, 10), μένεις στο ίδιο βάρος και προσπαθείς να προσθέσεις μία επανάληψη."] },
  { q: ["I added weight and now I get fewer than 6 reps. What now?", "Ανέβασα βάρος και κάνω λιγότερες από 6 επαναλήψεις. Τι κάνω;"],
    a: ["The jump was too big. Go back to the old weight, or use a smaller step next time. Microloading helps: add a 0.5-1.25 kg plate instead of the full step. A good jump costs 1-3 reps and leaves you around 8-10.", "Το βήμα ήταν πολύ μεγάλο. Γύρνα στο προηγούμενο βάρος ή χρησιμοποίησε μικρότερο βήμα την επόμενη φορά. Βοηθά το microloading: πρόσθεσε δίσκο 0,5-1,25 κιλών αντί για το πλήρες βήμα. Ένα σωστό άλμα κοστίζει 1-3 επαναλήψεις και σε αφήνει γύρω στο 8-10."] },
  { q: ["I had a bad day and got fewer reps than last time.", "Είχα κακή μέρα και έκανα λιγότερες επαναλήψεις από την προηγούμενη φορά."],
    a: ["Log what really happened and add a session note (sleep, stress, a busy gym). One weak session is normal. Repeat the same weight next time. If it happens three sessions in a row, tell your coach.", "Κατάγραψε ό,τι έγινε και πρόσθεσε σημείωση προπόνησης (ύπνος, άγχος, κόσμος στο γυμναστήριο). Μία αδύναμη προπόνηση είναι φυσιολογική. Επανέλαβε το ίδιο βάρος την επόμενη φορά. Αν γίνει τρεις φορές στη σειρά, πες το στον προπονητή σου."] },
  { q: ["How do I write reps for each set?", "Πώς γράφω τις επαναλήψεις κάθε σετ;"],
    a: ["Enter the weight and the reps for every set on its own row. In the Plan sheet you can type sets as weight x reps, for example 100x8 100x8 95x9. For comparisons, 10, 9 means 10 reps on set 1 and 9 on set 2.", "Γράφεις το βάρος και τις επαναλήψεις κάθε σετ στη δική του γραμμή. Στο φύλλο του Πλάνου μπορείς να γράψεις σετ ως βάρος x επαναλήψεις, π.χ. 100x8 100x8 95x9. Στα παραδείγματα, 10, 9 σημαίνει 10 επαναλήψεις στο 1ο σετ και 9 στο 2ο."] },
  { q: ["Why did the app add or remove sets for next week?", "Γιατί η εφαρμογή πρόσθεσε ή αφαίρεσε σετ για την επόμενη εβδομάδα;"],
    a: ["Because of your feedback. Good pump, an easy workload and muscles that healed early say you can handle more. A heavy workload or muscles that are still sore say you should do less. You can see each change in the Plan tab, under Feedback ledger.", "Λόγω της ανατροφοδότησής σου. Καλό pump, εύκολος φόρτος και μύες που πέρασαν νωρίς λένε ότι αντέχεις περισσότερα. Βαρύς φόρτος ή μύες που πονούν ακόμα λένε ότι πρέπει να κάνεις λιγότερα. Βλέπεις κάθε αλλαγή στην καρτέλα Πλάνο, στο Ιστορικό ανατροφοδότησης."] },
  { q: ["What is the deload week for? Do I have to do it?", "Σε τι χρησιμεύει η εβδομάδα deload; Είναι υποχρεωτική;"],
    a: ["Yes, do it. It is where you recover from the block. Use lighter weights or fewer sets as the plan shows, and keep the effort easy. After it, start the next block from the weights you reached before the deload, not from the deload weights.", "Ναι, κάνε την. Εκεί αποκαθίστασαι από το μπλοκ. Χρησιμοποίησε ελαφρύτερα βάρη ή λιγότερα σετ όπως δείχνει το πλάνο και κράτα την προσπάθεια εύκολη. Μετά ξεκίνα το επόμενο μπλοκ από τα βάρη που είχες φτάσει πριν το deload, όχι από τα βάρη του deload."] },
  { q: ["The machine I need is busy. Can I swap the exercise?", "Το μηχάνημα που χρειάζομαι είναι πιασμένο. Μπορώ να αλλάξω άσκηση;"],
    a: ["Yes. Use Swap exercise inside the session and choose a similar movement for the same muscle. Your sets move over at the same effective load. Tell your coach if you do this often, so the plan can change.", "Ναι. Χρησιμοποίησε το Swap exercise μέσα στην προπόνηση και διάλεξε παρόμοια κίνηση για τον ίδιο μυ. Τα σετ μεταφέρονται με το ίδιο πραγματικό φορτίο. Πες το στον προπονητή σου αν το κάνεις συχνά, για να αλλάξει το πλάνο."] },
  { q: ["The weight stack jumps by 5 kg and that is too much.", "Η στοίβα ανεβαίνει ανά 5 κιλά και είναι πολύ."],
    a: ["Add a small magnetic or add-on plate on top of the stack, next to the pin (0.5-1.25 kg). Log the total weight. On barbells and plate-loaded machines use fractional plates of 0.25, 0.5 or 1.25 kg.", "Πρόσθεσε έναν μικρό μαγνητικό ή πρόσθετο δίσκο πάνω στη στοίβα, δίπλα στον πείρο (0,5-1,25 κιλά). Κατάγραψε το συνολικό βάρος. Σε μπάρες και μηχανήματα με δίσκους χρησιμοποίησε μικροδίσκους των 0,25, 0,5 ή 1,25 κιλών."] },
  { q: ["Does the plan change if I miss a session?", "Αλλάζει το πλάνο αν χάσω μια προπόνηση;"],
    a: ["The plan stays as it is. Do the missed session when you can in the same week, or skip it and carry on with the next one. Do not double up to catch up. Tell your coach if you miss more than one in a week.", "Το πλάνο μένει ως έχει. Κάνε τη χαμένη προπόνηση όταν μπορείς μέσα στην ίδια εβδομάδα ή παράλειψέ την και συνέχισε με την επόμενη. Μην κάνεις διπλές για να τα καλύψεις. Πες στον προπονητή σου αν χάσεις περισσότερες από μία σε μια εβδομάδα."] },
  { q: ["Muscle soreness or pain: how do I tell the difference?", "Μυϊκός πόνος ή τραυματισμός: πώς ξεχωρίζω;"],
    a: ["Soreness is a dull ache in the muscle belly, 1-3 days after training, and it eases with movement. Pain is sharp or in a joint or tendon, or it gets worse as you train. Rate soreness in the app. For pain, stop the exercise and message your coach.", "Ο μυϊκός πόνος είναι θαμπός πόνος στο σώμα του μυός, 1-3 μέρες μετά την προπόνηση, και μειώνεται με την κίνηση. Ο τραυματισμός είναι οξύς ή σε άρθρωση ή τένοντα ή χειροτερεύει όσο προπονείσαι. Τον μυϊκό πόνο τον βαθμολογείς στην εφαρμογή. Για τραυματισμό, σταμάτα την άσκηση και στείλε μήνυμα στον προπονητή σου."] },
  { q: ["Does the app work without internet?", "Δουλεύει η εφαρμογή χωρίς ίντερνετ;"],
    a: ["Yes. Log in once, then you can log in the gym without signal. Your changes sync when you are back online.", "Ναι. Συνδέεσαι μία φορά και μετά καταγράφεις στο γυμναστήριο χωρίς σήμα. Οι αλλαγές συγχρονίζονται όταν επανέλθεις online."] },
  { q: ["How does my coach see my training?", "Πώς βλέπει ο προπονητής μου την προπόνησή μου;"],
    a: ["Everything you log syncs to your coach. They can comment on a session and change your plan. You get a notice on every screen until you open it. Your session notes are the best way to explain a weak or strong day.", "Ό,τι καταγράφεις συγχρονίζεται με τον προπονητή σου. Μπορεί να σχολιάσει μια προπόνηση και να αλλάξει το πλάνο σου. Παίρνεις ειδοποίηση σε κάθε οθόνη μέχρι να την ανοίξεις. Οι σημειώσεις προπόνησης είναι ο καλύτερος τρόπος να εξηγήσεις μια αδύναμη ή δυνατή μέρα."] },
  { q: ["Should the weight change if the range is not 6-12?", "Αλλάζει ο κανόνας αν το εύρος δεν είναι 6-12;"],
    a: ["No, the rule is the same. Use the top number of your range as the signal: with 8-15, you go up when the first set reaches 15. With 5-10, when it reaches 10.", "Όχι, ο κανόνας είναι ο ίδιος. Χρησιμοποίησε το άνω όριο του εύρους σου ως σήμα: με 8-15 ανεβαίνεις όταν το πρώτο σετ φτάσει 15. Με 5-10, όταν φτάσει 10."] },
];

/* ---------- Start here ---------- */

export const START: { title: L; text: L }[] = [
  { title: ["Open today's session", "Άνοιξε τη σημερινή προπόνηση"], text: ["Train shows this week's sessions. Tap one to open it. Plan shows the whole block and the weeks ahead.", "Η καρτέλα Προπόνηση δείχνει τις προπονήσεις της εβδομάδας. Πάτα μία για να την ανοίξεις. Το Πλάνο δείχνει ολόκληρο το μπλοκ και τις επόμενες εβδομάδες."] },
  { title: ["Check what to beat", "Δες τι πρέπει να ξεπεράσεις"], text: ["Each exercise shows last time's weight and reps and an aim line, for example: Beat last time by a rep. That is your target for the session.", "Κάθε άσκηση δείχνει το βάρος και τις επαναλήψεις της προηγούμενης φοράς και μια γραμμή στόχου, π.χ. Ξεπέρασε την προηγούμενη φορά κατά μία επανάληψη. Αυτός είναι ο στόχος σου."] },
  { title: ["Log every set", "Κατάγραψε κάθε σετ"], text: ["Enter the weight, the reps and your RIR, then tap the circle to mark the set done. The rest timer starts for you.", "Γράψε το βάρος, τις επαναλήψεις και το RIR σου και πάτα τον κύκλο για να ολοκληρωθεί το σετ. Το χρονόμετρο ανάπαυσης ξεκινά μόνο του."] },
  { title: ["Rate it after", "Βαθμολόγησέ την μετά"], text: ["At the end, rate the pump and the workload for each muscle. Next time you train that muscle, rate the soreness. The app uses the three answers to adjust your sets.", "Στο τέλος, βαθμολόγησε το pump και τον φόρτο κάθε μυός. Την επόμενη φορά που τον προπονείς, βαθμολόγησε τον πόνο. Η εφαρμογή χρησιμοποιεί τις τρεις απαντήσεις για να προσαρμόσει τα σετ σου."] },
  { title: ["Follow your coach", "Ακολούθησε τον προπονητή σου"], text: ["When your coach changes the plan or sends a program, a notice appears on every screen. Open it before your next session.", "Όταν ο προπονητής σου αλλάζει το πλάνο ή σου στέλνει πρόγραμμα, εμφανίζεται ειδοποίηση σε κάθε οθόνη. Άνοιξέ την πριν την επόμενη προπόνηση."] },
];

/* ---------- Progression guide (the coach's linear progression guide) ---------- */

export const RULE: L[] = [
  ["Prescribed range: for example 6-12 reps. Stay on the same weight every session and add reps until the first set reaches 12 or more.", "Προτεινόμενο εύρος: π.χ. 6-12 επαναλήψεις. Μένεις στο ίδιο βάρος σε κάθε προπόνηση και προσθέτεις επαναλήψεις μέχρι το πρώτο σετ να φτάσει 12 ή περισσότερες."],
  ["Same weight, more reps: each session aims to beat the last, even by one rep on one set.", "Ίδιο βάρος, περισσότερες επαναλήψεις: κάθε προπόνηση στοχεύει να ξεπεράσει την προηγούμενη, έστω κατά μία επανάληψη σε ένα σετ."],
  ["Top of the range on the first set (12 or more): next session the weight goes up.", "Άνω όριο στο πρώτο σετ (12 ή περισσότερες): στην επόμενη προπόνηση ανεβαίνει το βάρος."],
  ["Go up by the smallest possible step so the reps land back inside the range, around 8-10, never under 6.", "Η αύξηση γίνεται με το μικρότερο δυνατό βήμα, ώστε οι επαναλήψεις να επιστρέψουν μέσα στο εύρος, περίπου 8-10, ποτέ κάτω από 6."],
  ["The other sets do not need to reach 12. They are lower because of fatigue (12, 9 is fine). If the first set is still under 12 (11, 10), keep the weight and try to add a rep.", "Τα υπόλοιπα σετ δεν χρειάζεται να φτάσουν το 12. Είναι χαμηλότερα λόγω κόπωσης (12, 9 είναι εντάξει). Αν το πρώτο σετ είναι ακόμα κάτω από 12 (11, 10), μένεις στο ίδιο βάρος και προσπαθείς να προσθέσεις μία επανάληψη."],
  ["If the new weight gives fewer than 6 reps, the jump was too big. Use a smaller step next time.", "Αν το νέο βάρος δίνει λιγότερες από 6 επαναλήψεις, το βήμα ήταν πολύ μεγάλο. Την επόμενη φορά χρησιμοποίησε μικρότερη αύξηση."],
];

/** One row is one week: the weight and the reps of each set. `flag` marks the week the first set hit the top ("top") and the week the weight went up ("up" fine, "big" too big). */
export interface Week { w: number; kg: number; reps: string; flag?: "top" | "up" | "big" }
export interface Example { id: string; name: L; range: string; note: L; weeks: Week[] }
export const EXAMPLES: Example[] = [
  { id: "a", name: ["Example A: Incline DB Curl, +1 kg", "Παράδειγμα Α: Incline DB Curl, +1 κιλό"], range: "6-12",
    note: ["Weeks 1-3: the weight stays at 10 kg and the reps climb. Week 4: the first set hits 12, the target is met. Week 5: 11 kg, and the reps fall to 10, 9. That is back inside the range, nowhere near 6. The climb starts again.", "Εβδομάδες 1-3: το βάρος μένει 10 κιλά και οι επαναλήψεις ανεβαίνουν. Εβδομάδα 4: το πρώτο σετ φτάνει 12, ο στόχος επιτεύχθηκε. Εβδομάδα 5: 11 κιλά και οι επαναλήψεις πέφτουν στις 10, 9. Είναι μέσα στο εύρος, μακριά από το 6. Η άνοδος ξεκινά ξανά."],
    weeks: [{ w: 1, kg: 10, reps: "9, 8" }, { w: 2, kg: 10, reps: "10, 9" }, { w: 3, kg: 10, reps: "11, 10" }, { w: 4, kg: 10, reps: "12, 11", flag: "top" }, { w: 5, kg: 11, reps: "10, 9", flag: "up" }] },
  { id: "b", name: ["Example B: Smith OHP, +2.5 kg", "Παράδειγμα Β: Smith OHP, +2,5 κιλά"], range: "6-12",
    note: ["The second set stays lower, and that is fine: only the first set needs to hit 12. In week 4 the result is 12, 9. The first set reached 12, so the weight goes up even though the second did not. Week 5: 42.5 kg (only +1.25 kg per side), reps 10, 8.", "Το δεύτερο σετ μένει χαμηλότερα και δεν πειράζει: μόνο το πρώτο σετ χρειάζεται να φτάσει 12. Την εβδομάδα 4 το αποτέλεσμα είναι 12, 9. Το πρώτο σετ έφτασε 12, οπότε το βάρος ανεβαίνει ακόμα κι αν το δεύτερο δεν έφτασε. Εβδομάδα 5: 42,5 κιλά (μόλις +1,25 κιλό ανά πλευρά), επαναλήψεις 10, 8."],
    weeks: [{ w: 1, kg: 40, reps: "9, 7" }, { w: 2, kg: 40, reps: "10, 8" }, { w: 3, kg: 40, reps: "11, 9" }, { w: 4, kg: 40, reps: "12, 9", flag: "top" }, { w: 5, kg: 42.5, reps: "10, 8", flag: "up" }] },
  { id: "c1", name: ["Example C, right: Lat Pulldown, +2.5 kg", "Παράδειγμα Γ, σωστό: Lat Pulldown, +2,5 κιλά"], range: "6-12",
    note: ["Correct. A 5% jump costs about 1-3 reps and keeps you in the range: 10, 9.", "Σωστό. Μια αύξηση 5% κοστίζει περίπου 1-3 επαναλήψεις και σε κρατά μέσα στο εύρος: 10, 9."],
    weeks: [{ w: 1, kg: 50, reps: "10, 9" }, { w: 2, kg: 50, reps: "11, 10" }, { w: 3, kg: 50, reps: "12, 11", flag: "top" }, { w: 4, kg: 52.5, reps: "10, 9", flag: "up" }] },
  { id: "c2", name: ["Example C, wrong: Lat Pulldown, +10 kg", "Παράδειγμα Γ, λάθος: Lat Pulldown, +10 κιλά"], range: "6-12",
    note: ["Too aggressive. A 20% jump takes you out of the range: 5, 4 reps. The set stops being productive for the target. Go back and use a smaller step.", "Υπερβολικό. Μια αύξηση 20% σε βγάζει από το εύρος: 5, 4 επαναλήψεις. Το σετ παύει να είναι παραγωγικό για τον στόχο. Γύρνα πίσω και χρησιμοποίησε μικρότερο βήμα."],
    weeks: [{ w: 1, kg: 50, reps: "10, 9" }, { w: 2, kg: 50, reps: "11, 10" }, { w: 3, kg: 50, reps: "12, 11", flag: "top" }, { w: 4, kg: 60, reps: "5, 4", flag: "big" }] },
];

export const STEPS: { name: string; step: L }[] = [
  { name: "CG Chest Press", step: ["2.5 kg", "2,5 κιλά"] }, { name: "Lat Pulldown", step: ["2.5 kg", "2,5 κιλά"] }, { name: "RDL", step: ["2.5 kg", "2,5 κιλά"] },
  { name: "Smith Platz Squat", step: ["2.5 kg", "2,5 κιλά"] }, { name: "Smith OHP", step: ["2.5 kg (1.25 per side)", "2,5 κιλά (1,25 ανά πλευρά)"] }, { name: "Chest Supported Row", step: ["2.5 kg", "2,5 κιλά"] },
  { name: "1L Smith GM", step: ["1.25-2.5 kg", "1,25-2,5 κιλά"] }, { name: "Adductors", step: ["2.5-5 kg (stack)", "2,5-5 κιλά (στοίβα)"] }, { name: "ES Bicep Curl", step: ["2.5 kg", "2,5 κιλά"] },
  { name: "Tricep Pushdown", step: ["1.25-2.5 kg", "1,25-2,5 κιλά"] }, { name: "1A Katana Ext.", step: ["1.25-2.5 kg", "1,25-2,5 κιλά"] }, { name: "Incline DB Curl", step: ["1 kg", "1 κιλό"] },
  { name: "DB Fly", step: ["1 kg", "1 κιλό"] }, { name: "Diagonal DB Raise", step: ["0.5-1 kg", "0,5-1 κιλό"] }, { name: "DB Wrist Curl", step: ["0.5-1 kg", "0,5-1 κιλό"] },
];

export const STEP_RULE: L = ["Rule of thumb: use roughly 2-5% of the current weight. Isolation and dumbbell moves get the smallest step (micro-plates, 0.5-1 kg). Big machine and Smith compound lifts can take 2.5 kg. The same rule works for any range (5-10, 8-15, 6-20): the top number of that range is the trigger. Your coach sets your own step for each exercise.", "Εμπειρικός κανόνας: περίπου 2-5% του τρέχοντος βάρους. Οι ασκήσεις απομόνωσης και με αλτήρες παίρνουν το μικρότερο βήμα (μικροδίσκοι, 0,5-1 κιλό). Οι μεγάλες σύνθετες σε μηχάνημα ή Smith μπορούν να πάρουν 2,5 κιλά. Ο ίδιος κανόνας ισχύει για κάθε εύρος (5-10, 8-15, 6-20): το άνω όριο του εύρους είναι το σήμα. Ο προπονητής σου ορίζει το δικό σου βήμα για κάθε άσκηση."];

export const MICRO: { intro: L; items: L[]; example: L } = {
  intro: ["Sometimes even the smallest standard step is too big and the reps would drop under 6, for example when a machine stack jumps by 5 kg. Then add the extra weight in smaller pieces:", "Μερικές φορές ακόμα και το μικρότερο τυπικό βήμα είναι μεγάλο και οι επαναλήψεις θα έπεφταν κάτω από 6, π.χ. όταν η στοίβα ενός μηχανήματος ανεβαίνει ανά 5 κιλά. Τότε πρόσθεσε το επιπλέον βάρος σε μικρότερα κομμάτια:"],
  items: [
    ["Machines: put a small magnetic or add-on plate on top of the weight stack, next to the pin (typically 0.5-1.25 kg).", "Μηχανήματα: βάλε έναν μικρό μαγνητικό ή πρόσθετο δίσκο πάνω στη στοίβα, δίπλα στο pin (συνήθως 0,5-1,25 κιλά)."],
    ["Barbell, Smith machine, plate-loaded machines: use fractional plates (0.25, 0.5, 1.25 kg) on the bar or sleeve.", "Μπάρα, Smith, μηχανήματα με δίσκους: χρησιμοποίησε μικροδίσκους (0,25, 0,5, 1,25 κιλά) στη μπάρα ή στο μανίκι."],
    ["Dumbbells and cables: use the smallest increment available, or add a light clip-on or magnetic plate.", "Αλτήρες και καλώδια: χρησιμοποίησε το μικρότερο διαθέσιμο βήμα ή πρόσθεσε έναν ελαφρύ δίσκο με κλιπ ή μαγνήτη."],
  ],
  example: ["Example: instead of going from 50 kg to 52.5 kg, add a 1.25 kg plate to get 51.25 kg. The reps drop by only one or two and you stay comfortably inside 6-12. Repeat the same process each time you reach the top of the range.", "Παράδειγμα: αντί να πας από 50 σε 52,5 κιλά, πρόσθεσε δίσκο 1,25 κιλών για 51,25 κιλά. Οι επαναλήψεις πέφτουν μόνο κατά μία ή δύο και μένεις άνετα μέσα στο 6-12. Επανάλαβε την ίδια διαδικασία κάθε φορά που φτάνεις το άνω όριο."],
};

export const TRACK: L[] = [
  ["Log the weight and the reps for each set (10, 9 means 10 reps on set 1 and 9 on set 2).", "Κατάγραψε το βάρος και τις επαναλήψεις κάθε σετ (10, 9 σημαίνει 10 επαναλήψεις στο 1ο σετ και 9 στο 2ο)."],
  ["Before each session look at last time's numbers: top reached on the first set, load the next step. Otherwise repeat the weight and try to add a rep. The app shows this for you as the aim line.", "Πριν από κάθε προπόνηση δες τους αριθμούς της προηγούμενης φοράς: έφτασες το άνω όριο στο πρώτο σετ, βάλε το επόμενο βήμα. Αλλιώς επανέλαβε το βάρος και προσπάθησε να προσθέσεις μία επανάληψη. Η εφαρμογή σου το δείχνει ως γραμμή στόχου."],
  ["Deload week: reduce the load or the volume as programmed. Resume the progression after it from the weights you reached before the deload.", "Εβδομάδα deload: μείωσε το φορτίο ή τον όγκο όπως έχει προγραμματιστεί. Συνέχισε την πρόοδο μετά από αυτήν από τα βάρη που είχες φτάσει πριν το deload."],
];

/* ---------- Screen text ---------- */

export const T = {
  title: ["Learn", "Μάθε"] as L,
  start: ["Start", "Αρχή"] as L, progression: ["Progression", "Πρόοδος"] as L, terms: ["Terms", "Όροι"] as L, faq: ["FAQ", "Ερωτήσεις"] as L,
  startSub: ["A five minute read. How a session works in Ledger and what the main words mean.", "Διάβασμα πέντε λεπτών. Πώς δουλεύει μια προπόνηση στο Ledger και τι σημαίνουν οι βασικές λέξεις."] as L,
  firstWords: ["Three words to know first", "Τρεις λέξεις που πρέπει να ξέρεις πρώτα"] as L,
  readNext: ["Read next: how weight goes up", "Διάβασε μετά: πώς ανεβαίνει το βάρος"] as L,
  markRead: ["I have read this", "Το διάβασα"] as L, read: ["Marked as read", "Σημειώθηκε ως διαβασμένο"] as L,
  search: ["Search the terms", "Αναζήτηση όρων"] as L, none: ["No term matches. Try another word, or ask your coach.", "Κανένας όρος δεν ταιριάζει. Δοκίμασε άλλη λέξη ή ρώτα τον προπονητή σου."] as L,
  progSub: ["How to know when to add weight. This is the rule your coach uses for you.", "Πώς καταλαβαίνεις πότε να προσθέσεις βάρος. Είναι ο κανόνας που χρησιμοποιεί ο προπονητής σου."] as L,
  rule: ["The rule", "Ο κανόνας"] as L, examples: ["Worked examples", "Παραδείγματα"] as L, steps: ["Typical steps by exercise", "Τυπικά βήματα ανά άσκηση"] as L,
  micro: ["If the next step is still too hard: microloading", "Αν το επόμενο βήμα είναι ακόμα δύσκολο: microloading"] as L, track: ["How to track it", "Πώς το παρακολουθείς"] as L,
  week: ["Week", "Εβδομάδα"] as L, weight: ["Weight", "Βάρος"] as L, repsH: ["Reps per set", "Επαναλήψεις ανά σετ"] as L, exercise: ["Exercise", "Άσκηση"] as L, step: ["Step", "Βήμα"] as L,
  top: ["Top of range", "Άνω όριο"] as L, up: ["Weight up", "Ανεβαίνει το βάρος"] as L, big: ["Step too big", "Πολύ μεγάλο βήμα"] as L,
  faqSub: ["Quick answers to what clients ask most.", "Γρήγορες απαντήσεις σε ό,τι ρωτούν συχνότερα οι πελάτες."] as L,
  illus: ["All numbers are examples, not real client data.", "Όλοι οι αριθμοί είναι ενδεικτικά παραδείγματα και όχι πραγματικά δεδομένα πελάτη."] as L,
  promptTitle: ["New here? Read the quick guide", "Νέος εδώ; Διάβασε τον σύντομο οδηγό"] as L,
  promptText: ["Five minutes on RIR, how weight goes up and what the words in the app mean.", "Πέντε λεπτά για το RIR, πώς ανεβαίνει το βάρος και τι σημαίνουν οι λέξεις στην εφαρμογή."] as L,
  promptOpen: ["Open the guide", "Άνοιξε τον οδηγό"] as L,
  what: ["What is RIR?", "Τι είναι το RIR;"] as L,
};
