export function HowItWorks() {
  return <section className="how" id="how">
    <h2>How two readers can count what neither saw</h2>
    <div className="columns">
      <div>
        <h3>The overlap is the clue</h3>
        <p>If two people work separately and keep finding the same mistakes, there are probably not many others. If they keep finding different ones, there must be more. The mathematician George Pólya worked this out for proofreaders in 1976. Biologists count fish the same way.</p>
      </div>
      <div>
        <h3>The usual sum is too hopeful</h3>
        <p>It assumes every mistake is equally easy to see. A missing word hides from everyone. We checked the sum against ten people who had each marked the same 50 essays, and it kept guessing too low. So this app uses a version fitted to what those people really missed.</p>
      </div>
      <div>
        <h3>Nobody can copy</h3>
        <p>The count only works if the readers worked blind. That rule lives in the database, not on this page: a reader’s marks are not sent to anyone until the other reader has handed in.</p>
      </div>
    </div>
    <table>
      <caption>How far off each guess was, on average, about the mistakes two readers both missed</caption>
      <thead><tr><th scope="col">Guess</th><th scope="col">Short pages, about 10 mistakes found</th><th scope="col">Whole essays, about 50 found</th></tr></thead>
      <tbody>
        <tr><th scope="row">Nothing is left</th><td>2.1</td><td>10.2</td></tr>
        <tr><th scope="row">The usual sum</th><td>1.8</td><td>6.9</td></tr>
        <tr className="ours"><th scope="row">This app</th><td>1.5</td><td>4.5</td></tr>
      </tbody>
    </table>
    <div className="limit">
      <h3>How to fool it</h3>
      <p>Skim. Two people who only glance at a page find the same easy mistakes, and that agreement looks like proof. When we cut both readers in our test down to the obvious mistakes, the app guessed 1 when 9 were left. So it times both readers, and says so when somebody rushed.</p>
    </div>
    <p className="aside">Tested on readers and essays the numbers were not fitted on. The essays were written by students learning English, and a mistake counted if at least half of the other readers marked it. Flyers may behave differently, which is why the sample above keeps its own score. Data: <a href="https://aclanthology.org/P15-1068/">Bryant and Ng, 2015</a>.</p>
  </section>
}
