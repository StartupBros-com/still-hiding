export function HowItWorks() {
  return <section className="how" id="how">
    <h2>Count the mistakes nobody found</h2>
    <p className="lead">Still Hiding is for whoever signs off the flyer, menu or program before paying to print it. Two people read the same page separately, and the app tells you roughly how many mistakes neither of them saw.</p>
    <div className="columns">
      <div>
        <h3>Why not just ask an AI?</h3>
        <p>We asked six to proofread this flyer. Five caught all ten slips in spelling and grammar. None of them caught all three facts that contradict each other. Any checker can tell you what it found. None of them tells you what is left.</p>
      </div>
      <div>
        <h3>How can you count what nobody saw?</h3>
        <p>By how much the two readers overlap. If they keep finding the same mistakes, there are probably not many others. If they keep finding different ones, there must be more. The mathematician George Pólya worked this out for proofreaders in 1976. Biologists count fish the same way.</p>
      </div>
      <div>
        <h3>Why are the marks sealed?</h3>
        <p>The count only works if neither reader saw the other’s marks. So the database, not this page, holds them back until both readers have handed in.</p>
      </div>
    </div>
    <div className="evidence">
      <div>
        <h3>How good is the count?</h3>
        <p>We tried it on three documents whose mistakes were all known in advance. Each was checked by 15 to 22 people who were not allowed to compare notes. The average pair missed more than half.</p>
        <table>
          <caption>Mistakes still hiding after an average pair had read</caption>
          <thead><tr><th scope="col">Document</th><th scope="col">Really left</th><th scope="col">Textbook formula</th><th scope="col">This app</th></tr></thead>
          <tbody>
            <tr><th scope="row">Technical paper</th><td>20</td><td>9</td><td className="ours">25</td></tr>
            <tr><th scope="row">Parking garage plan</th><td>19</td><td>7</td><td className="ours">13</td></tr>
            <tr><th scope="row">Cash machine plan</th><td>17</td><td>7</td><td className="ours">15</td></tr>
          </tbody>
        </table>
        <p>The textbook formula treats every mistake as equally easy to see, but a missing word hides from almost everyone. This app allows for that. One guess can still be far off, so trust the range. It is meant to hold four times in five. On these documents it held at least 82% of the time, and it held 78% of the time in a test it had never seen, 50 programmers hunting for known bugs.</p>
      </div>
      <div>
        <h3>When is it wrong?</h3>
        <p>When people skim. Two people who only glance at a page find the same easy mistakes, and that looks like proof that it is clean. When we cut both readers in one test down to the obvious mistakes, the app guessed one or two were left, on average. The truth was about nine. So the app times both readers, and warns you if either one rushed.</p>
        <p>When people barely look. In a second bug hunt, 19 of the 49 programmers found nothing at all, and the range held only 26% of the time.</p>
        <p>None of these documents was a flyer. Once ten visitors have tried the sample flyer, their result shows how the count has done on it. Data: <a href="https://www.wohlin.eu/stvr95.pdf">paper</a>, <a href="https://lup.lub.lu.se/search/files/2596645/777880.pdf">both plans</a>, <a href="https://doi.org/10.6084/m9.figshare.5808609">first bug hunt</a>, <a href="https://doi.org/10.5281/zenodo.5653341">second</a>. <a href="https://github.com/StartupBros-com/still-hiding/blob/main/study/check.py">Check our sums</a>.</p>
      </div>
    </div>
  </section>
}
