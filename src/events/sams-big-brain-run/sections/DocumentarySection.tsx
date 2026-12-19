import { useCampaignModals } from "../context/campaignModals";
import { DOCUMENTARY_VIDEO_URL } from "../config";
import { PeopleWithIdeasCredit } from "../components/PeopleWithIdeasCredit";
import "./DocumentarySection.css";

export function DocumentarySection() {
  const { openDonate } = useCampaignModals();

  return (
    <section className="bbr-section" id="documentary" aria-labelledby="bbr-doc-title">
      <div className="bbr-wrap">
        <div className="bbr-doc">
          <div className="bbr-doc-video">
            <iframe
              src={DOCUMENTARY_VIDEO_URL}
              title="Sam's Big Brain Run promo video"
              allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              loading="lazy"
            />
          </div>
          <div className="bbr-doc-copy bbr-stack">
            <p className="bbr-eyebrow">The Wider Story</p>
            <h2 id="bbr-doc-title" className="bbr-h3">
              THE PEOPLE WE MEET ARE PART OF THE STORY.
            </h2>
            <p className="bbr-body">
              Along the route, we’re making space for patients, whānau, carers, clinicians and researchers to share
              their experiences.
            </p>
            <p className="bbr-body">
              Through filmed conversations and stories from the road, we want more New Zealanders to understand what
              living with brain cancer means, and why supporting research matters.
            </p>
            <PeopleWithIdeasCredit label="Filmed by" tone="dark" className="bbr-doc-credit" />
            <div className="bbr-doc-ask">
              <h3>Help take this further.</h3>
              <p className="bbr-body">Every contribution is a way to get involved.</p>
              <button className="bbr-btn" type="button" onClick={() => openDonate("documentary")}>
                No Brainer - Donate
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}



