import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, ScanLine, CalendarDays, Users, Network, ChartNoAxesCombined,
  Search, Plus, LogIn, LogOut, Clock3, ChevronDown, Menu, X, Trash2, Pencil,
  UserRound, CheckCircle2, AlertCircle, Filter, ArrowUpRight, Settings2
} from "lucide-react";

const starter = {
  teams: [],
  periods: [],
  members: [],
  meetings: [],
  quickPickers: []
};

const readStore = () => {
  try {
    const v = localStorage.getItem("clubtrack-data-v2");
    if (!v) return starter;

    const data = JSON.parse(v);

    // Migrate older prototype data: sub-roles are no longer used.
    data.teams = (data.teams || []).map(({ subroles, ...team }) => ({
      ...team,
      roles: team.roles || []
    }));

    data.members = (data.members || []).map(member => ({
      ...member,
      assignments: (member.assignments || []).map(({ subrole, ...assignment }) => assignment)
    }));

    data.quickPickers = data.quickPickers || [];

    data.meetings = (data.meetings || []).map(meeting => ({
      ...meeting,
      requirements: meeting.requirements || [],
      attendance: meeting.attendance || []
    }));

    return { ...starter, ...data };
  } catch {
    return starter;
  }
};

const uid = (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

// Parse YYYY-MM-DD as a local calendar date, not UTC. This prevents
// dates from displaying as the previous day in time zones behind UTC.
const localDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const fmtDate = (d) => {
  if (!d) return "—";
  const [year, month, day] = d.split("-").map(Number);
  if (!year || !month || !day) return "—";
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
};

const fmtTime = (d) => d
  ? new Date(d).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    })
  : "—";

function App() {
  const [data, setData] = useState(readStore);
  const [page, setPage] = useState("Dashboard");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [activeMeeting, setActiveMeeting] = useState(data.meetings[0]?.id || "");
  const [query, setQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [scanValue, setScanValue] = useState("");
  const [notice, setNotice] = useState(null);
  const [modal, setModal] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const scanRef = useRef(null);

  useEffect(() => {
    localStorage.setItem("clubtrack-data-v2", JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(null), 3200);
      return () => clearTimeout(t);
    }
  }, [notice]);

  const active = data.meetings.find(m => m.id === activeMeeting) || data.meetings[0];

  const getMember = id => data.members.find(m => m.id === id);
  const getTeam = id => data.teams.find(t => t.id === id);
  const getPeriod = id => data.periods.find(p => p.id === id)?.name || "No period";

  const expectedMembers = (meeting) => data.members.filter(member =>
    meeting.requirements.some(req =>
      member.assignments.some(a =>
        a.teamId === req.teamId && (req.role === "*" || a.role === req.role)
      )
    )
  );

  const presentCount = meeting => meeting?.attendance.filter(a => a.in).length || 0;

  const overall = useMemo(() => {
    let expected = 0;
    let attended = 0;

    data.meetings.forEach(m => {
      const members = expectedMembers(m);
      expected += members.length;
      attended += members.filter(x =>
        m.attendance.some(a => a.memberId === x.id && a.in)
      ).length;
    });

    return expected ? Math.round(attended / expected * 100) : 0;
  }, [data]);

  const update = fn => setData(old => fn(structuredClone(old)));

  function handleScan(e) {
    e.preventDefault();

    const pin = scanValue.trim();

    if (!/^\d{6}$/.test(pin)) {
      setNotice({ type: "error", text: "Enter a valid 6-digit ID." });
      return;
    }

    if (!active) {
      setNotice({ type: "error", text: "Create or select a meeting first." });
      return;
    }

    const member = data.members.find(m => m.pin === pin);

    if (!member) {
      setNotice({ type: "error", text: "No member found with that ID." });
      setScanValue("");
      return;
    }

    if (!expectedMembers(active).some(m => m.id === member.id)) {
      setNotice({
        type: "error",
        text: `${member.name} is not assigned to this meeting.`
      });
      setScanValue("");
      return;
    }

    const existing = active.attendance.find(a => a.memberId === member.id);

    if (!existing) {
      update(d => {
        const m = d.meetings.find(x => x.id === active.id);
        m.attendance.push({
          memberId: member.id,
          in: new Date().toISOString(),
          out: null
        });
        return d;
      });

      setNotice({ type: "success", text: `${member.name} signed in.` });

    } else if (!existing.out) {
      update(d => {
        const a = d.meetings
          .find(x => x.id === active.id)
          .attendance.find(x => x.memberId === member.id);

        a.out = new Date().toISOString();
        return d;
      });

      setNotice({ type: "success", text: `${member.name} signed out.` });

    } else {
      setNotice({
        type: "error",
        text: `${member.name} has already signed out.`
      });
    }

    setScanValue("");
    scanRef.current?.focus();
  }

  function saveMember(form) {
    const pin = form.pin.trim();

    if (!/^\d{6}$/.test(pin)) {
      setNotice({
        type: "error",
        text: "Student ID must contain exactly 6 digits."
      });
      return;
    }

    if (data.members.some(m => m.pin === pin && m.id !== form.id)) {
      setNotice({
        type: "error",
        text: "That ID is already assigned to another member."
      });
      return;
    }

    update(d => {
      const member = {
        id: form.id || uid("m"),
        name: form.name.trim(),
        grade: form.grade,
        pin,
        assignments: form.assignments
      };

      const index = d.members.findIndex(m => m.id === member.id);

      if (index >= 0) {
        d.members[index] = member;
      } else {
        d.members.push(member);
      }

      return d;
    });

    setModal(null);
    setNotice({ type: "success", text: "Member saved." });
  }

  // FIX: Update the existing meeting when an ID is provided.
  function saveMeeting(form) {
    if (!form.name.trim()) return;

    const meetingId = form.id || uid("mt");

    update(d => {
      const existingIndex = d.meetings.findIndex(m => m.id === meetingId);
      const existing = existingIndex >= 0 ? d.meetings[existingIndex] : null;

      const savedMeeting = {
        id: meetingId,
        name: form.name.trim(),
        date: form.date,
        periodId: form.periodId,
        requirements: form.requirements,

        // Preserve existing attendance when editing meeting details.
        attendance: existing
          ? existing.attendance
          : (form.attendance || [])
      };

      if (existingIndex >= 0) {
        d.meetings[existingIndex] = savedMeeting;
      } else {
        d.meetings.unshift(savedMeeting);
      }

      return d;
    });

    setActiveMeeting(meetingId);
    setModal(null);

    setNotice({
      type: "success",
      text: form.id ? "Meeting updated." : "Meeting created."
    });
  }

  function saveQuickPicker(name, requirements) {
    const cleanName = name.trim();

    if (!cleanName || !requirements.length) return false;

    update(d => {
      const existing = d.quickPickers.find(
        p => p.name.toLowerCase() === cleanName.toLowerCase()
      );

      if (existing) {
        existing.requirements = requirements;
      } else {
        d.quickPickers.push({
          id: uid("qp"),
          name: cleanName,
          requirements
        });
      }

      return d;
    });

    setNotice({ type: "success", text: "Quick picker saved." });
    return true;
  }

  function deleteQuickPicker(id) {
    update(d => {
      d.quickPickers = d.quickPickers.filter(p => p.id !== id);
      return d;
    });
  }

  function addTeam(name) {
    if (!name.trim()) return;

    update(d => {
      d.teams.push({
        id: uid("t"),
        name: name.trim(),
        roles: []
      });

      return d;
    });

    setNotice({ type: "success", text: "Team created." });
  }

  function addPeriod(name) {
    if (!name.trim()) return;

    update(d => {
      d.periods.push({
        id: uid("p"),
        name: name.trim()
      });

      return d;
    });

    setNotice({ type: "success", text: "Period created." });
  }

  function editTeam(team) {
    const name = prompt("Team name", team.name);

    if (name === null || !name.trim()) return;

    update(d => {
      const t = d.teams.find(x => x.id === team.id);
      if (t) t.name = name.trim();
      return d;
    });
  }

  function deleteTeam(team) {
    if (!confirm(
      `Delete ${team.name}? Member assignments and meeting requirements using this team will also be removed.`
    )) return;

    update(d => {
      d.teams = d.teams.filter(x => x.id !== team.id);

      d.members.forEach(m => {
        m.assignments = m.assignments.filter(a => a.teamId !== team.id);
      });

      d.meetings.forEach(m => {
        m.requirements = m.requirements.filter(r => r.teamId !== team.id);
      });

      d.quickPickers.forEach(p => {
        p.requirements = p.requirements.filter(r => r.teamId !== team.id);
      });

      return d;
    });
  }

  function renameRole(teamId, oldName) {
    const name = prompt("Role name", oldName);

    if (name === null || !name.trim()) return;

    update(d => {
      const t = d.teams.find(x => x.id === teamId);
      if (!t) return d;

      t.roles = t.roles.map(x => x === oldName ? name.trim() : x);

      d.members.forEach(m => {
        m.assignments.forEach(a => {
          if (a.teamId === teamId && a.role === oldName) {
            a.role = name.trim();
          }
        });
      });

      d.meetings.forEach(m => {
        m.requirements.forEach(r => {
          if (r.teamId === teamId && r.role === oldName) {
            r.role = name.trim();
          }
        });
      });

      d.quickPickers.forEach(p => {
        p.requirements.forEach(r => {
          if (r.teamId === teamId && r.role === oldName) {
            r.role = name.trim();
          }
        });
      });

      return d;
    });
  }

  function removeRole(teamId, roleName) {
    if (!confirm(
      `Delete role "${roleName}"? Related member assignments and meeting requirements will be removed.`
    )) return;

    update(d => {
      const t = d.teams.find(x => x.id === teamId);

      if (t) {
        t.roles = t.roles.filter(x => x !== roleName);
      }

      d.members.forEach(m => {
        m.assignments = m.assignments.filter(
          a => !(a.teamId === teamId && a.role === roleName)
        );
      });

      d.meetings.forEach(m => {
        m.requirements = m.requirements.filter(
          r => !(r.teamId === teamId && r.role === roleName)
        );
      });

      d.quickPickers.forEach(p => {
        p.requirements = p.requirements.filter(
          r => !(r.teamId === teamId && r.role === roleName)
        );
      });

      return d;
    });
  }

  function editPeriod(period) {
    const name = prompt("Attendance period name", period.name);

    if (name === null || !name.trim()) return;

    update(d => {
      const p = d.periods.find(x => x.id === period.id);
      if (p) p.name = name.trim();
      return d;
    });
  }

  function deletePeriod(period) {
    if (!confirm(
      `Delete period "${period.name}"? Meetings in this period will become unassigned.`
    )) return;

    update(d => {
      d.periods = d.periods.filter(x => x.id !== period.id);

      d.meetings.forEach(m => {
        if (m.periodId === period.id) m.periodId = "";
      });

      return d;
    });
  }

  function deleteMeeting(meeting) {
    if (!confirm(
      `Delete meeting "${meeting.name}" and its attendance records?`
    )) return;

    update(d => {
      d.meetings = d.meetings.filter(x => x.id !== meeting.id);
      return d;
    });

    if (activeMeeting === meeting.id) {
      setActiveMeeting("");
    }
  }

  function deleteMember(id) {
    if (!confirm(
      "Delete this member? Their historical attendance entries will remain but won't show a name."
    )) return;

    update(d => {
      d.members = d.members.filter(m => m.id !== id);
      return d;
    });
  }

  const nav = [
    ["Dashboard", LayoutDashboard],
    ["Attendance", ScanLine],
    ["Meetings", CalendarDays],
    ["Members", Users],
    ["Teams & Roles", Network],
    ["Reports", ChartNoAxesCombined]
  ];

  const selectedMember = data.members.find(m => m.id === selectedMemberId);
  const title = page === "Teams & Roles"
    ? "Teams & roles"
    : page === "Member Profile"
      ? (selectedMember?.name || "Member profile")
      : page;

  const subtitle = {
    Dashboard: "A quick look at your club's attendance.",
    Attendance: "Scan member IDs to record meeting attendance.",
    Meetings: "Create meetings and choose who is expected to attend.",
    Members: "Manage your club's member directory.",
    "Teams & Roles": "Organize your club teams and roles.",
    Reports: "Review attendance across meetings and periods.",
    "Member Profile": "View member information and their complete attendance history."
  }[page];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><ScanLine size={21} /></div>
          <div>
            <b>ClubTrack</b>
            <small>ATTENDANCE MANAGER</small>
          </div>
          <button className="mobile-close" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="club-switch">
          <div className="club-avatar">C</div>
          <div>
            <b>My Club</b>
            <small>Club workspace · configure your club</small>
          </div>
          <ChevronDown size={16} />
        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={page === label ? "nav-item active" : "nav-item"}
              onClick={() => {
                setPage(label);
                setMobileOpen(false);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              {label === "Attendance" && <i className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><Settings2 size={17} /></div>
            <b>Setup workspace</b>
            <p>Start with an empty club and configure your own teams, roles, and periods.</p>
          </div>

          <div className="user-mini">
            <div className="user-avatar">A</div>
            <div>
              <b>Administrator</b>
              <small>Club admin</small>
            </div>
            <ChevronDown size={15} />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setMobileOpen(true)}>
            <Menu />
          </button>

          <div className="breadcrumb">
            Workspace <span>/</span> <b>{title}</b>
          </div>

          <div className="top-actions">
            <span className="status-dot" />
            <span className="saved-label">All changes saved</span>
            <div className="top-avatar">A</div>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>

            {page === "Members" && (
              <button className="primary-btn" onClick={() => setModal({ type: "member" })}>
                <Plus size={17} /> Add member
              </button>
            )}

            {page === "Meetings" && (
              <button className="primary-btn" onClick={() => setModal({ type: "meeting" })}>
                <Plus size={17} /> Create meeting
              </button>
            )}
            {page === "Member Profile" && (
              <button className="outline-btn" onClick={() => setPage("Members")}>
                <ArrowUpRight size={15} /> Back to members
              </button>
            )}
          </div>

          {page === "Dashboard" && (
            <Dashboard
              data={data}
              overall={overall}
              expectedMembers={expectedMembers}
              getMember={getMember}
              getPeriod={getPeriod}
              setPage={setPage}
              setActiveMeeting={setActiveMeeting}
              setModal={setModal}
            />
          )}

          {page === "Attendance" && (
            <section className="stack">
              <div className="panel scan-panel">
                <div className="panel-title">
                  <div>
                    <h2>Meeting check-in</h2>
                    <p>Scan a member barcode or enter their 6-digit ID.</p>
                  </div>
                  <span className="live-pill"><i /> LIVE SESSION</span>
                </div>

                <label className="field-label">SELECT MEETING</label>

                <select
                  className="select meeting-select"
                  value={active?.id || ""}
                  onChange={e => setActiveMeeting(e.target.value)}
                >
                  {data.meetings.map(m => (
                    <option value={m.id} key={m.id}>
                      {m.name} · {fmtDate(m.date)}
                    </option>
                  ))}
                </select>

                {active ? (
                  <>
                    <form className="scan-form" onSubmit={handleScan}>
                      <div className="scan-icon"><ScanLine size={25} /></div>
                      <input
                        ref={scanRef}
                        autoFocus
                        value={scanValue}
                        onChange={e => setScanValue(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="Scan or type 6-digit ID"
                        inputMode="numeric"
                        maxLength={6}
                      />
                      <button className="primary-btn" type="submit">
                        Submit ID <ArrowUpRight size={16} />
                      </button>
                    </form>

                    <div className="scan-hint">
                      <span><kbd>USB scanner</kbd> Usually types directly into this field</span>
                      <span>Example ID: <b>064320</b></span>
                    </div>
                  </>
                ) : (
                  <div className="empty-state">Create a meeting to start recording attendance.</div>
                )}
              </div>

              {active && (
                <div className="panel">
                  <div className="panel-title">
                    <div>
                      <h2>Meeting attendance</h2>
                      <p>
                        {expectedMembers(active).length} members expected · {presentCount(active)} signed in
                      </p>
                    </div>
                    <span className="count-pill">
                      {presentCount(active)} / {expectedMembers(active).length}
                    </span>
                  </div>

                  <AttendanceTable
                    meeting={active}
                    members={data.members}
                    teams={data.teams}
                  />
                </div>
              )}
            </section>
          )}

          {page === "Meetings" && (
            <div className="panel">
              <div className="panel-title">
                <div>
                  <h2>All meetings</h2>
                  <p>{data.meetings.length} meetings in this club</p>
                </div>
              </div>

              {data.meetings.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>MEETING</th>
                        <th>DATE</th>
                        <th>PERIOD</th>
                        <th>EXPECTED</th>
                        <th>ATTENDED</th>
                        <th></th>
                      </tr>
                    </thead>

                    <tbody>
                      {data.meetings.map(m => (
                        <tr key={m.id}>
                          <td><b>{m.name}</b></td>
                          <td>{fmtDate(m.date)}</td>
                          <td><span className="soft-tag">{getPeriod(m.periodId)}</span></td>
                          <td>{expectedMembers(m).length}</td>
                          <td>{m.attendance.filter(a => a.in).length}</td>
                          <td>
                            <div className="row-actions">
                              <button
                                title="Edit meeting"
                                onClick={() => setModal({ type: "meeting", meeting: m })}
                              >
                                <Pencil size={15} />
                              </button>

                              <button
                                title="Take attendance"
                                onClick={() => {
                                  setActiveMeeting(m.id);
                                  setPage("Attendance");
                                }}
                              >
                                <ArrowUpRight size={15} />
                              </button>

                              <button title="Delete meeting" onClick={() => deleteMeeting(m)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="No meetings yet" text="Create your first meeting to get started." />
              )}
            </div>
          )}

          {page === "Members" && (
            <div className="panel">
              <div className="toolbar">
                <div className="searchbox">
                  <Search size={17} />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search name or student ID..."
                  />
                </div>
                <span className="muted small">{data.members.length} members</span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>MEMBER</th>
                      <th>STUDENT ID</th>
                      <th>GRADE</th>
                      <th>TEAMS & ROLES</th>
                      <th></th>
                    </tr>
                  </thead>

                  <tbody>
                    {data.members
                      .filter(m => (m.name + " " + m.pin).toLowerCase().includes(query.toLowerCase()))
                      .map(m => (
                        <tr key={m.id}>
                          <td>
                            <div className="member-cell">
                              <div className="member-avatar">
                                {m.name.split(" ").map(x => x[0]).join("").slice(0, 2)}
                              </div>
                              <button
                                type="button"
                                className="member-name-link"
                                onClick={() => {
                                  setSelectedMemberId(m.id);
                                  setPage("Member Profile");
                                }}
                              >
                                {m.name}
                              </button>
                            </div>
                          </td>
                          <td><code>{m.pin}</code></td>
                          <td>Grade {m.grade}</td>
                          <td>
                            <div className="tag-list">
                              {m.assignments.map((a, i) => (
                                <span className="soft-tag" key={i}>
                                  {getTeam(a.teamId)?.name || "Unknown"} · {a.role}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button title="Edit" onClick={() => setModal({ type: "member", member: m })}>
                                <Pencil size={15} />
                              </button>
                              <button title="Delete" onClick={() => deleteMember(m.id)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {data.members.length === 0 && (
                <Empty title="No members yet" text="Add your first club member." />
              )}
            </div>
          )}

          {page === "Teams & Roles" && (
            <TeamsPage
              teams={data.teams}
              periods={data.periods}
              addTeam={addTeam}
              addPeriod={addPeriod}
              update={update}
              setNotice={setNotice}
              editTeam={editTeam}
              deleteTeam={deleteTeam}
              renameRole={renameRole}
              removeRole={removeRole}
              editPeriod={editPeriod}
              deletePeriod={deletePeriod}
            />
          )}

          {page === "Reports" && (
            <Reports
              data={data}
              expectedMembers={expectedMembers}
              getMember={getMember}
              getPeriod={getPeriod}
              periodFilter={periodFilter}
              setPeriodFilter={setPeriodFilter}
              onSelectMember={id => {
                setSelectedMemberId(id);
                setPage("Member Profile");
              }}
            />
          )}

          {page === "Member Profile" && selectedMember && (
            <MemberProfile
              member={selectedMember}
              meetings={data.meetings}
              periods={data.periods}
              teams={data.teams}
              getPeriod={getPeriod}
              onBack={() => setPage("Members")}
            />
          )}

          {page === "Member Profile" && !selectedMember && (
            <div className="panel">
              <Empty title="Member not found" text="This member may have been deleted." />
              <button className="outline-btn" onClick={() => setPage("Members")}>Back to members</button>
            </div>
          )}
        </div>
      </main>

      {notice && (
        <div className={`toast ${notice.type}`}>
          <span>
            {notice.type === "success"
              ? <CheckCircle2 size={18} />
              : <AlertCircle size={18} />}
          </span>
          {notice.text}
        </div>
      )}

      {modal?.type === "member" && (
        <MemberModal
          member={modal.member}
          teams={data.teams}
          onClose={() => setModal(null)}
          onSave={saveMember}
        />
      )}

      {modal?.type === "meeting" && (
        <MeetingModal
          meeting={modal.meeting}
          teams={data.teams}
          periods={data.periods}
          quickPickers={data.quickPickers || []}
          onClose={() => setModal(null)}
          onSave={saveMeeting}
          onSaveQuickPicker={saveQuickPicker}
          onDeleteQuickPicker={deleteQuickPicker}
        />
      )}
    </div>
  );
}

function Dashboard({
  data,
  overall,
  expectedMembers,
  getMember,
  getPeriod,
  setPage,
  setActiveMeeting,
  setModal
}) {
  const recent = [...data.meetings]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const todaysMeeting = data.meetings.find(
    meeting => meeting.date === localDateKey()
  );

  const totalExpected = data.meetings.reduce(
    (n, m) => n + expectedMembers(m).length,
    0
  );

  const totalAttended = data.meetings.reduce(
    (n, m) => n + m.attendance.filter(a => a.in).length,
    0
  );

  return (
    <div className="stack">
      <div className="welcome-banner">
        <div>
          <span className="eyebrow">CLUB OVERVIEW</span>
          <h2>Good day, Administrator 👋</h2>
          <p>Here's what's happening with your club attendance.</p>
        </div>

        {todaysMeeting ? (
          <button
            className="light-btn"
            onClick={() => {
              setActiveMeeting(todaysMeeting.id);
              setPage("Attendance");
            }}
          >
            <ScanLine size={16} /> Take attendance
          </button>
        ) : (
          <button
            className="light-btn"
            onClick={() => setModal({ type: "meeting" })}
          >
            <Plus size={16} /> Create meeting
          </button>
        )}

        <div className="banner-shape" />
      </div>

      <div className="stats-grid">
        <Stat
          icon={Users}
          label="Total members"
          value={data.members.length}
          note="In your member directory"
          color="blue"
        />
        <Stat
          icon={CalendarDays}
          label="Total meetings"
          value={data.meetings.length}
          note="Recorded meetings"
          color="purple"
        />
        <Stat
          icon={ChartNoAxesCombined}
          label="Overall attendance"
          value={`${overall}%`}
          note={`${totalAttended} of ${totalExpected} expected check-ins`}
          color="green"
        />
        <Stat
          icon={Clock3}
          label="Active periods"
          value={data.periods.length}
          note="Custom attendance periods"
          color="orange"
        />
      </div>

      <div className="two-col">
        <div className="panel">
          <div className="panel-title">
            <div>
              <h2>Recent meetings</h2>
              <p>Your latest club activity</p>
            </div>
            <button className="text-btn" onClick={() => setPage("Meetings")}>
              View all <ArrowUpRight size={14} />
            </button>
          </div>

          {recent.length ? (
            <div className="meeting-list">
              {recent.map(m => (
                <div className="meeting-row" key={m.id}>
                  <div className="meeting-date">
                    <b>{new Date(m.date + "T12:00:00").getDate()}</b>
                    <small>
                      {new Date(m.date + "T12:00:00").toLocaleDateString(undefined, {
                        month: "short"
                      })}
                    </small>
                  </div>

                  <div className="meeting-info">
                    <b>{m.name}</b>
                    <small>{getPeriod(m.periodId)} · {expectedMembers(m).length} expected</small>
                  </div>

                  <div className="meeting-attended">
                    <b>{m.attendance.filter(a => a.in).length}/{expectedMembers(m).length}</b>
                    <small>present</small>
                  </div>

                  <button
                    className="icon-btn"
                    onClick={() => {
                      setActiveMeeting(m.id);
                      setPage("Attendance");
                    }}
                  >
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="No meetings" text="Create a meeting to see activity here." />
          )}
        </div>

        <div className="panel">
          <div className="panel-title">
            <div>
              <h2>Attendance snapshot</h2>
              <p>Check-ins compared with expected attendance</p>
            </div>
          </div>

          <div className="big-percent">{overall}<span>%</span></div>

          <div className="progress-track">
            <div style={{ width: `${overall}%` }} />
          </div>

          <div className="snapshot-legend">
            <span><i className="legend-green" /> Attended <b>{totalAttended}</b></span>
            <span><i className="legend-gray" /> Expected <b>{totalExpected}</b></span>
          </div>

          <div className="snapshot-footer">
            <span>Across all recorded meetings</span>
            <button className="text-btn" onClick={() => setPage("Reports")}>
              View reports <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Quick actions</h2>
            <p>Common tasks for club administrators</p>
          </div>
        </div>

        <div className="quick-grid">
          <Quick
            icon={Users}
            title="Add a member"
            desc="Create a student profile"
            onClick={() => setPage("Members")}
          />
          <Quick
            icon={CalendarDays}
            title="Create meeting"
            desc="Set up a new club meeting"
            onClick={() => setModal({ type: "meeting" })}
          />
          <Quick
            icon={Network}
            title="Manage teams"
            desc="Edit teams and roles"
            onClick={() => setPage("Teams & Roles")}
          />
          <Quick
            icon={ChartNoAxesCombined}
            title="View reports"
            desc="Explore attendance data"
            onClick={() => setPage("Reports")}
          />
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, note, color }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}><Icon size={19} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function Quick({ icon: Icon, title, desc, onClick }) {
  return (
    <button className="quick-action" onClick={onClick}>
      <div className="quick-icon"><Icon size={19} /></div>
      <div>
        <b>{title}</b>
        <small>{desc}</small>
      </div>
      <ArrowUpRight size={16} />
    </button>
  );
}

function Empty({ title, text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><CalendarDays size={22} /></div>
      <b>{title}</b>
      <span>{text}</span>
    </div>
  );
}

function AttendanceTable({ meeting, members, teams }) {
  const expected = members.filter(m =>
    meeting.requirements.some(r =>
      m.assignments.some(a => a.teamId === r.teamId && a.role === r.role)
    )
  );

  const record = id => meeting.attendance.find(a => a.memberId === id);

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>MEMBER</th>
            <th>TEAM</th>
            <th>STATUS</th>
            <th>SIGN IN</th>
            <th>SIGN OUT</th>
          </tr>
        </thead>

        <tbody>
          {expected.map(m => {
            const a = record(m.id);

            return (
              <tr key={m.id}>
                <td>
                  <div className="member-cell">
                    <div className="member-avatar">
                      {m.name.split(" ").map(x => x[0]).join("").slice(0, 2)}
                    </div>
                    <b>{m.name}</b>
                  </div>
                </td>

                <td>
                  {m.assignments
                    .filter(x => meeting.requirements.some(
                      r => r.teamId === x.teamId && r.role === x.role
                    ))
                    .map(x => teams.find(t => t.id === x.teamId)?.name)
                    .filter(Boolean)
                    .join(", ")}
                </td>

                <td>
                  {!a
                    ? <span className="status absent">Not signed in</span>
                    : a.out
                      ? <span className="status complete">Signed out</span>
                      : <span className="status present">Present</span>}
                </td>

                <td>{fmtTime(a?.in)}</td>
                <td>{fmtTime(a?.out)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {expected.length === 0 && (
        <Empty
          title="No expected members"
          text="Adjust this meeting's team and role requirements."
        />
      )}
    </div>
  );
}

function TeamsPage({
  teams,
  periods,
  addTeam,
  addPeriod,
  update,
  setNotice,
  editTeam,
  deleteTeam,
  renameRole,
  removeRole,
  editPeriod,
  deletePeriod
}) {
  const [teamName, setTeamName] = useState("");
  const [periodName, setPeriodName] = useState("");
  const [newRole, setNewRole] = useState({});

  function addRole(teamId) {
    const name = (newRole[teamId] || "").trim();
    if (!name) return;

    update(d => {
      const t = d.teams.find(x => x.id === teamId);
      if (t && !t.roles.includes(name)) t.roles.push(name);
      return d;
    });

    setNewRole(x => ({ ...x, [teamId]: "" }));
    setNotice({ type: "success", text: "Role added." });
  }

  return (
    <div className="stack">
      <div className="two-col">
        <div className="panel">
          <div className="panel-title">
            <div>
              <h2>Teams</h2>
              <p>Create teams and define the roles within each team.</p>
            </div>
          </div>

          <form
            className="inline-add"
            onSubmit={e => {
              e.preventDefault();
              addTeam(teamName);
              setTeamName("");
            }}
          >
            <input
              value={teamName}
              onChange={e => setTeamName(e.target.value)}
              placeholder="New team name"
            />
            <button className="primary-btn"><Plus size={16} /> Add</button>
          </form>

          {teams.map(t => (
            <div className="team-card" key={t.id}>
              <div className="team-head">
                <div className="team-avatar"><Network size={18} /></div>
                <b>{t.name}</b>
                <span className="muted small">{t.roles.length} roles</span>

                <button
                  className="mini-action"
                  onClick={() => editTeam(t)}
                  title="Rename team"
                >
                  <Pencil size={13} />
                </button>

                <button
                  className="mini-action danger"
                  onClick={() => deleteTeam(t)}
                  title="Delete team"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              <div className="tag-list">
                {t.roles.map(r => (
                  <span className="editable-tag" key={r}>
                    <span>{r}</span>
                    <button title="Rename role" onClick={() => renameRole(t.id, r)}>
                      <Pencil size={11} />
                    </button>
                    <button title="Delete role" onClick={() => removeRole(t.id, r)}>
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>

              <div className="inline-add compact">
                <input
                  value={newRole[t.id] || ""}
                  onChange={e => setNewRole(x => ({ ...x, [t.id]: e.target.value }))}
                  placeholder="Add a role"
                />
                <button className="outline-btn" onClick={() => addRole(t.id)}>
                  Add role
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="panel">
          <div className="panel-title">
            <div>
              <h2>Attendance periods</h2>
              <p>Optional categories for organizing meetings.</p>
            </div>
          </div>

          <p className="body-copy">
            Different clubs can organize attendance differently. Use years, seasons,
            project phases, or any labels that make sense for your club.
          </p>

          <form
            className="inline-add"
            onSubmit={e => {
              e.preventDefault();
              addPeriod(periodName);
              setPeriodName("");
            }}
          >
            <input
              value={periodName}
              onChange={e => setPeriodName(e.target.value)}
              placeholder="e.g. 2026 or On-Season"
            />
            <button className="primary-btn"><Plus size={16} /> Add</button>
          </form>

          <div className="period-list">
            {periods.map(p => (
              <div className="period-row" key={p.id}>
                <div className="period-icon"><Filter size={16} /></div>
                <b>{p.name}</b>
                <span className="muted small">Custom period</span>

                <button
                  className="mini-action"
                  onClick={() => editPeriod(p)}
                  title="Rename period"
                >
                  <Pencil size={13} />
                </button>

                <button
                  className="mini-action danger"
                  onClick={() => deletePeriod(p)}
                  title="Delete period"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Reports({
  data,
  expectedMembers,
  getMember,
  getPeriod,
  periodFilter,
  setPeriodFilter,
  onSelectMember
}) {
  const meetings = data.meetings.filter(
    m => periodFilter === "all" || m.periodId === periodFilter
  );

  const rows = data.members.map(member => {
    let expected = 0;
    let attended = 0;

    meetings.forEach(m => {
      if (expectedMembers(m).some(x => x.id === member.id)) {
        expected++;
        if (m.attendance.some(a => a.memberId === member.id && a.in)) attended++;
      }
    });

    return {
      ...member,
      expected,
      attended,
      pct: expected ? Math.round(attended / expected * 100) : null
    };
  })
    .filter(x => x.expected > 0)
    .sort((a, b) => b.pct - a.pct);

  const averageAttendees = meetings.length
    ? meetings.reduce((sum, meeting) => sum + meeting.attendance.filter(a => a.in).length, 0) / meetings.length
    : 0;
  const averageMemberRate = rows.length
    ? Math.round(rows.reduce((sum, member) => sum + member.pct, 0) / rows.length)
    : 0;

  return (
    <div className="stack">
      <div className="report-filter panel">
        <div>
          <h2>Attendance report</h2>
          <p>Choose a period to filter the report.</p>
        </div>

        <select
          className="select"
          value={periodFilter}
          onChange={e => setPeriodFilter(e.target.value)}
        >
          <option value="all">All periods</option>
          {data.periods.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      <div className="stats-grid three">
        <Stat
          icon={CalendarDays}
          label="Meetings included"
          value={meetings.length}
          note="In selected period"
          color="purple"
        />
        <Stat
          icon={Users}
          label="Average attendees per meeting"
          value={averageAttendees.toFixed(1)}
          note="Members who checked in"
          color="blue"
        />
        <Stat
          icon={ChartNoAxesCombined}
          label="Average member attendance rate"
          value={`${averageMemberRate}%`}
          note="Average of eligible members' rates"
          color="green"
        />
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Member attendance</h2>
            <p>
              Attendance is calculated from meetings where the member matched
              the required team and role. Select a member to view their profile.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>MEETINGS EXPECTED</th>
                <th>ATTENDED</th>
                <th>ATTENDANCE</th>
              </tr>
            </thead>

            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td>
                    <div className="member-cell">
                      <div className="member-avatar">
                        {r.name.split(" ").map(x => x[0]).join("").slice(0, 2)}
                      </div>
                      <button
                        type="button"
                        className="member-name-link"
                        onClick={() => onSelectMember(r.id)}
                      >
                        {r.name}
                      </button>
                    </div>
                  </td>
                  <td>{r.expected}</td>
                  <td>{r.attended}</td>
                  <td>
                    <div className="percent-cell">
                      <b>{r.pct}%</b>
                      <div className="mini-track">
                        <div style={{ width: `${r.pct}%` }} />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!rows.length && (
            <Empty
              title="No report data"
              text="Create meetings and assign members to required teams and roles."
            />
          )}
        </div>
      </div>
    </div>
  );
}

function MemberProfile({ member, meetings, periods, teams, getPeriod, onBack }) {
  const assignments = member.assignments || [];
  const orderedMeetings = [...meetings].sort((a, b) => a.date.localeCompare(b.date));

  const history = orderedMeetings.map(meeting => {
    const required = (meeting.requirements || []).some(req =>
      assignments.some(a => a.teamId === req.teamId && (req.role === "*" || a.role === req.role))
    );
    const record = (meeting.attendance || []).find(a => a.memberId === member.id && a.in);
    const status = !required ? "not-required" : record ? "attended" : "absent";
    return { meeting, required, attended: !!record, status };
  });

  const rateFor = meetingList => {
    const expected = meetingList.filter(item => item.required);
    const attended = expected.filter(item => item.attended).length;
    return {
      expected: expected.length,
      attended,
      pct: expected.length ? Math.round(attended / expected.length * 100) : null
    };
  };

  const allRate = rateFor(history);
  const periodRates = periods.map(period => ({
    ...period,
    ...rateFor(history.filter(item => item.meeting.periodId === period.id))
  }));

  const statusLabel = status => status === "attended"
    ? "Attended"
    : status === "absent"
      ? "Absent"
      : "Not required";

  return (
    <div className="stack member-profile">
      <div className="panel profile-overview">
        <div className="profile-identity">
          <div className="profile-avatar">
            {member.name.split(" ").map(x => x[0]).join("").slice(0, 2)}
          </div>
          <div>
            <h2>{member.name}</h2>
            <p>Student ID: {member.pin} <span>·</span> Grade {member.grade}</p>
          </div>
        </div>
        <div className="profile-assignments">
          <b>Teams &amp; roles</b>
          <div className="tag-list">
            {assignments.length ? assignments.map((a, i) => (
              <span className="soft-tag" key={`${a.teamId}-${a.role}-${i}`}>
                {teams.find(t => t.id === a.teamId)?.name || "Unknown team"} · {a.role}
              </span>
            )) : <span className="muted small">No team or role assignments</span>}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Attendance rates</h2>
            <p>Only meetings where this member was expected are included in each rate.</p>
          </div>
        </div>
        <div className="profile-rate-grid">
          <div className="profile-rate-card overall-rate">
            <span>All meetings</span>
            <strong>{allRate.pct === null ? "—" : `${allRate.pct}%`}</strong>
            <small>{allRate.attended} of {allRate.expected} expected meetings</small>
          </div>
          {periodRates.map(period => (
            <div className="profile-rate-card" key={period.id}>
              <span>{period.name}</span>
              <strong>{period.pct === null ? "—" : `${period.pct}%`}</strong>
              <small>{period.attended} of {period.expected} expected meetings</small>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Attendance history</h2>
            <p>Each box represents one meeting, arranged from oldest to newest.</p>
          </div>
          <span className="muted small">{history.length} meetings</span>
        </div>

        <div className="history-legend">
          <span><i className="history-dot attended" /> Attended</span>
          <span><i className="history-dot absent" /> Expected but absent</span>
          <span><i className="history-dot not-required" /> Not required</span>
        </div>

        {history.length ? (
          <div className="meeting-history-grid">
            {history.map(({ meeting, status }) => (
              <div
                key={meeting.id}
                className={`history-meeting ${status}`}
                title={`${meeting.name} · ${fmtDate(meeting.date)} · ${statusLabel(status)} · ${getPeriod(meeting.periodId)}`}
              >
                <b>{fmtDate(meeting.date)}</b>
                <span>{meeting.name}</span>
                <small>{statusLabel(status)}</small>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="No meeting history" text="Meetings will appear here once they have been created." />
        )}
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Meeting-by-meeting details</h2>
            <p>Complete history, including meetings where the member was not required.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>MEETING</th><th>DATE</th><th>PERIOD</th><th>STATUS</th></tr>
            </thead>
            <tbody>
              {history.map(({ meeting, status }) => (
                <tr key={meeting.id}>
                  <td><b>{meeting.name}</b></td>
                  <td>{fmtDate(meeting.date)}</td>
                  <td>{getPeriod(meeting.periodId)}</td>
                  <td><span className={`history-status ${status}`}>{statusLabel(status)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div><button className="outline-btn" onClick={onBack}>Back to members</button></div>
    </div>
  );
}

function MemberModal({ member, teams, onClose, onSave }) {
  const [name, setName] = useState(member?.name || "");
  const [grade, setGrade] = useState(member?.grade || "9");
  const [pin, setPin] = useState(member?.pin || "");

  const [assignments, setAssignments] = useState(
    (member?.assignments || []).map(({ subrole, ...a }) => a)
  );

  const [teamId, setTeamId] = useState(teams[0]?.id || "");
  const [role, setRole] = useState(teams[0]?.roles[0] || "");

  const team = teams.find(t => t.id === teamId);

  function addAssignment() {
    if (!teamId || !role) return;

    if (!assignments.some(a => a.teamId === teamId && a.role === role)) {
      setAssignments(a => [...a, { teamId, role }]);
    }
  }

  return (
    <Modal title={member ? "Edit member" : "Add member"} onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault();
          onSave({ id: member?.id, name, grade, pin, assignments });
        }}
        className="modal-form"
      >
        <div className="form-grid">
          <label>
            Full name
            <input
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Student name"
            />
          </label>

          <label>
            Grade
            <select value={grade} onChange={e => setGrade(e.target.value)}>
              {["9", "10", "11", "12", "Other"].map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>

          <label className="full">
            6-digit student ID
            <input
              required
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="e.g. 064320"
            />
          </label>
        </div>

        <div className="form-section">
          <b>Team assignments</b>
          <p>Add every team and role this member belongs to.</p>

          <div className="assignment-add">
            <select
              value={teamId}
              onChange={e => {
                const next = teams.find(t => t.id === e.target.value);
                setTeamId(e.target.value);
                setRole(next?.roles[0] || "");
              }}
            >
              {teams.map(t => (
                <option value={t.id} key={t.id}>{t.name}</option>
              ))}
            </select>

            <select value={role} onChange={e => setRole(e.target.value)}>
              {(team?.roles || []).map(r => (
                <option key={r}>{r}</option>
              ))}
            </select>

            <button
              type="button"
              className="outline-btn"
              onClick={addAssignment}
              disabled={!teamId || !role}
            >
              Add
            </button>
          </div>

          <div className="assignment-list">
            {assignments.map((a, i) => (
              <div key={i}>
                <span>
                  {teams.find(t => t.id === a.teamId)?.name} · {a.role}
                </span>
                <button
                  type="button"
                  onClick={() => setAssignments(x => x.filter((_, j) => j !== i))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="outline-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-btn">Save member</button>
        </div>
      </form>
    </Modal>
  );
}

function MeetingModal({
  meeting,
  teams,
  periods,
  quickPickers,
  onClose,
  onSave,
  onSaveQuickPicker,
  onDeleteQuickPicker
}) {
  const [name, setName] = useState(meeting?.name || "");
  const [date, setDate] = useState(
    meeting?.date || localDateKey()
  );
  const [periodId, setPeriodId] = useState(
    meeting?.periodId || periods[0]?.id || ""
  );

  const [requirements, setRequirements] = useState(meeting?.requirements || []);

  const [teamId, setTeamId] = useState(teams[0]?.id || "");
  const [role, setRole] = useState(teams[0]?.roles[0] || "");

  const [pickerName, setPickerName] = useState("");

  const team = teams.find(t => t.id === teamId);

  const addRequirements = items => setRequirements(current => {
    const merged = [...current];

    items.forEach(item => {
      if (!merged.some(r => r.teamId === item.teamId && r.role === item.role)) {
        merged.push(item);
      }
    });

    return merged;
  });

  function add() {
    if (teamId && role) {
      addRequirements([{ teamId, role }]);
    }
  }

  // Adds roles to the current selection, allowing multiple teams to be selected.
  function addAllForTeam() {
    if (teamId) {
      addRequirements((team?.roles || []).map(r => ({ teamId, role: r })));
    }
  }

  // Selects every role across every team.
  function addAll() {
    setRequirements(
      teams.flatMap(t => t.roles.map(r => ({ teamId: t.id, role: r })))
    );
  }

  function applyPicker(picker) {
    setRequirements(picker.requirements || []);
  }

  function savePicker() {
    if (onSaveQuickPicker(pickerName, requirements)) {
      setPickerName("");
    }
  }

  return (
    <Modal
      title={meeting ? "Edit meeting" : "Create meeting"}
      onClose={onClose}
    >
      <form
        className="modal-form"
        onSubmit={e => {
          e.preventDefault();
          onSave({
            id: meeting?.id,
            name,
            date,
            periodId,
            requirements,
            attendance: meeting?.attendance || []
          });
        }}
      >
        <label>
          Meeting name
          <input
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Weekly programming meeting"
          />
        </label>

        <div className="form-grid">
          <label>
            Date
            <input
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </label>

          <label>
            Attendance period
            <select value={periodId} onChange={e => setPeriodId(e.target.value)}>
              <option value="">No period</option>
              {periods.map(p => (
                <option value={p.id} key={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="form-section">
          <b>Quick selection</b>
          <p>Use a preset to quickly choose who is expected at this meeting.</p>

          <div className="stack">
            <button
              type="button"
              className="outline-btn"
              onClick={addAll}
              disabled={!teams.some(t => t.roles.length)}
            >
              All teams &amp; roles
            </button>

            <div className="assignment-add">
              <select
                value={teamId}
                onChange={e => {
                  const next = teams.find(t => t.id === e.target.value);
                  setTeamId(e.target.value);
                  setRole(next?.roles[0] || "");
                }}
              >
                {teams.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>

              <button
                type="button"
                className="outline-btn"
                onClick={addAllForTeam}
                disabled={!team?.roles?.length}
              >
                All roles for this team
              </button>
            </div>
          </div>

          {quickPickers.length > 0 && (
            <div className="assignment-list">
              <span className="muted small">Saved quick pickers</span>

              {quickPickers.map(p => (
                <div className="assignment-add" key={p.id}>
                  <button
                    type="button"
                    className="outline-btn"
                    onClick={() => applyPicker(p)}
                  >
                    {p.name}
                  </button>

                  <button
                    type="button"
                    className="mini-action danger"
                    title={`Delete ${p.name}`}
                    onClick={() => onDeleteQuickPicker(p.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="form-section">
          <b>Required teams and roles</b>
          <p>Members matching at least one selected team/role will be expected.</p>

          <div className="assignment-add">
            <select
              value={teamId}
              onChange={e => {
                const next = teams.find(t => t.id === e.target.value);
                setTeamId(e.target.value);
                setRole(next?.roles[0] || "");
              }}
            >
              {teams.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>

            <select value={role} onChange={e => setRole(e.target.value)}>
              {(team?.roles || []).map(r => (
                <option key={r}>{r}</option>
              ))}
            </select>

            <button
              type="button"
              className="outline-btn"
              onClick={add}
              disabled={!teamId || !role}
            >
              Add role
            </button>
          </div>

          <div className="assignment-list">
            {requirements.map((r, i) => (
              <div key={`${r.teamId}-${r.role}-${i}`}>
                <span>
                  {teams.find(t => t.id === r.teamId)?.name} · {r.role}
                </span>
                <button
                  type="button"
                  onClick={() => setRequirements(x => x.filter((_, j) => j !== i))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="inline-add compact">
            <input
              value={pickerName}
              onChange={e => setPickerName(e.target.value)}
              placeholder="Name this quick picker"
            />

            <button
              type="button"
              className="outline-btn"
              onClick={savePicker}
              disabled={!pickerName.trim() || !requirements.length}
            >
              Save quick picker
            </button>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="outline-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-btn">
            {meeting ? "Save changes" : "Create meeting"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h2>{title}</h2>
          <button onClick={onClose}><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default App;