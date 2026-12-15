# FurniGrid — Software Requirements Specification (SRS)

**Product:** FurniGrid  
**Document type:** Software Requirements Specification  
**Version:** 1.2  
**Status:** Proposed baseline for MVP development — Pakistan-first, free-tier evaluation build  
**Prepared:** 15 December 2026  
**Last updated:** 16 December 2026  
**Product category:** 3D furniture customization platform with an AI design assistant  
**Delivery context:** Personal internship project for supervisor review and evaluation; not a commercial production launch  
**Initial delivery target:** 2–3 weeks for a focused, free-tier evaluation MVP

---

## Document Control

| Item | Value |
|---|---|
| Product name | FurniGrid |
| Product description | Interactive furniture discovery, 3D customization, design saving, quotation requests, and AI-assisted design workflows |
| Primary users | Customers and store administrators |
| Target market | Pakistan (English UI, `en-PK` locale, PKR pricing) |
| Delivery context | Personal internship project for supervisor review and evaluation; not a production commercial service |
| Hosting constraint | Free-tier services only; no paid subscriptions, paid APIs, paid object storage, or credit-card-required services |
| Initial business model | Single furniture brand/storefront concept; commercial business model is not part of the evaluation MVP |
| Initial release | MVP 1.0 (SRS v1.1) |
| Document owner | Product / Engineering |
| Source of truth | This SRS, updated through version control |

### Revision History

| Version | Date | Summary |
|---|---|---|
| 1.0 | 15 Dec 2026 | Initial proposed baseline |
| 1.1 | 15 Dec 2026 | Localized to Pakistan (PKR, `en-PK`); repositioned as a free-tier-only internship evaluation MVP; updated architecture to Vercel Hobby + Render Free + Neon Free + ImgBB + Groq; replaced BDT examples; clarified P1 sharing scope and free-license 3D asset sourcing |
| 1.2 | 16 Dec 2026 | Recorded Day-1 asset selection (Zsky Executive Desk, CC-BY 3.0, verified bindings) and Day-2 Groq spike results (`openai/gpt-oss-120b`, 10 RPM free-tier limit, 3/3 scenarios passed); pinned the AI model decision |

> **Planning note:** This document describes the intended product and its evolution. Requirements labelled **MVP / P0** are the delivery commitment for the first 2–3 weeks. **P1** and **P2** requirements are planned extensions and must not expand the MVP without an explicit scope decision. The MVP is an evaluation project and must remain deliverable using free-tier services only.

## Table of Contents

1. [Introduction](#1-introduction)
2. [Product Vision and Scope](#2-product-vision-and-scope)
3. [Users and Roles](#3-users-and-roles)
4. [Core User Journeys](#4-core-user-journeys)
5. [Functional Requirements](#5-functional-requirements)
6. [AI Design Agent Specification](#6-ai-design-agent-specification)
7. [3D Configurator and Visual Experience](#7-3d-configurator-and-visual-experience)
8. [UX, UI, and Animation Requirements](#8-ux-ui-and-animation-requirements)
9. [Data Requirements and Conceptual Model](#9-data-requirements-and-conceptual-model)
10. [External Interfaces and API Requirements](#10-external-interfaces-and-api-requirements)
11. [Non-Functional Requirements](#11-non-functional-requirements)
12. [Security, Privacy, and AI Safety](#12-security-privacy-and-ai-safety)
13. [Analytics and Observability](#13-analytics-and-observability)
14. [Testing and Quality Assurance](#14-testing-and-quality-assurance)
15. [MVP Acceptance Criteria](#15-mvp-acceptance-criteria)
16. [Delivery Plan](#16-delivery-plan)
17. [Risks, Dependencies, and Mitigations](#17-risks-dependencies-and-mitigations)
18. [Future Roadmap](#18-future-roadmap)
19. [MVP Decisions](#19-mvp-decisions)
20. [Glossary](#20-glossary)
21. [Technical References](#21-technical-references)

---

# 1. Introduction

## 1.1 Purpose

This SRS defines the product scope, user-visible behavior, functional requirements, system constraints, architecture direction, AI-agent boundaries, 3D interaction requirements, and acceptance criteria for FurniGrid.

It is intended for:

- The developer implementing the frontend, backend, database, 3D experience, and AI integration.
- AI coding agents that need a stable product and engineering reference before changing code.
- Designers creating the public storefront, configurator, and administration experience.
- The internship supervisor and reviewers evaluating product thinking, usability, technical depth, and implementation quality.

The implementation must follow this document unless a requirement is explicitly changed and recorded. The delivered MVP is a **personal internship evaluation project**, not a commercial production service, and must be deployable using free-tier services only.

## 1.2 Product Summary

FurniGrid is a premium, interactive furniture customization web application. A visitor can explore furniture, open a product in an interactive 3D studio, customize supported dimensions and materials, see the model update, review a calculated estimate, save a design, and submit a quotation request.

An embedded **FurniGrid Design Agent** provides a conversational, agentic experience. It can understand design goals expressed in natural language, inspect the product catalogue and configuration rules, recommend compatible options, validate a proposed configuration, calculate an estimate, and offer an editable configuration preview. The customer remains in control of applying, saving, or submitting the result.

FurniGrid is not intended to be a generic chatbot or a static 3D showcase. The AI agent, configurator, pricing engine, saved designs, and quote workflow must operate on the same validated application data.

The MVP is designed for the Pakistani furniture market, uses **PKR** as its currency and `en-PK` formatting, and is delivered as an internship evaluation project for supervisor review. No real payments are collected and no paid third-party services are required.

## 1.3 Problem Statement

Customers often struggle to imagine how a customized piece of furniture will look before ordering it. Traditional product pages usually show fixed images and require customers to communicate custom requirements through lengthy messages. This can create uncertainty about materials, dimensions, price, compatibility, and the final result.

Furniture businesses also need a structured way to present available options, collect accurate requirements, estimate prices consistently, and review customer requests.

FurniGrid aims to reduce this friction by combining:

1. Interactive 3D product visualization.
2. Rule-based product customization and pricing.
3. Natural-language design assistance.
4. Persistent design snapshots and quotation requests.
5. A simple administration workspace for catalogue and request management.

## 1.4 Product Goals

- Deliver a memorable, polished, responsive visual experience.
- Demonstrate strong frontend engineering through real-time 3D interaction, animation, complex UI state, and performance optimization.
- Demonstrate full-stack engineering through authentication, authorization, relational data modelling, validation, pricing logic, APIs, and auditability.
- Use AI in a meaningful way that changes the user's workflow instead of adding a decorative chatbot.
- Make custom furniture decisions easier to understand before requesting a quote.
- Demonstrate a complete, deployable engineering project suitable for internship evaluation.
- Build a clean foundation that can be extended later toward a commercial SaaS product (future roadmap only).

## 1.5 Success Measures

The MVP will be considered successful when:

- A user can complete the primary journey without developer assistance.
- The 3D model visibly responds to supported customization choices.
- The same configuration produces the same calculated price in the UI and backend.
- The AI agent can propose a valid configuration using real catalogue options and can explain its recommendations.
- AI-proposed changes are previewed and require user approval before being applied or persisted.
- A customer can save a design and submit a quote request.
- An administrator can manage the demonstration catalogue and review quote requests.
- The public pages and configurator work on desktop and mobile, with a graceful fallback on devices that cannot render the 3D scene reliably.
- The complete MVP can be demonstrated through free public deployment URLs using only free-tier services, with no credit card or paid add-on required.
- The project documentation, seed data, tests, and demo flow are sufficient for an internship supervisor to review and evaluate the work.

## 1.6 Definitions and Conventions

- **MUST / SHALL:** Mandatory requirement.
- **SHOULD:** Strong recommendation; exceptions must be justified.
- **MAY:** Optional capability.
- **MVP / P0:** Required for the first release.
- **P1:** Important post-MVP improvement.
- **P2:** Longer-term enhancement.
- **Configuration:** A validated selection of dimensions, materials, finishes, and optional components for a product.
- **Design snapshot:** An immutable saved copy of a product configuration at a specific point in time.
- **Quote request:** A customer-submitted request asking the store to confirm feasibility, final price, and next steps.
- **Agentic workflow:** An AI-assisted process in which a model can select from a controlled set of application tools, inspect results, and take a bounded sequence of steps toward a user goal.

---

# 2. Product Vision and Scope

## 2.1 Product Vision

**Design furniture your way. See it. Refine it. Request it.**

FurniGrid should feel like a premium digital design studio rather than a conventional online catalogue. The visual experience should be elegant and immersive, while the underlying business logic remains clear, reliable, and testable.

## 2.2 MVP Scope — Included

The initial MVP will include:

1. Premium public landing page and furniture catalogue.
2. Product detail page with an interactive 3D model for at least one fully configured hero product.
3. A defined set of configurable options (for example: tabletop material, finish/color, leg style, and supported dimensions).
4. Validated configuration state shared by the option panel, 3D scene, price calculator, and AI agent.
5. Server-side pricing calculation based on administrator-defined rules.
6. Customer registration/login and basic account area.
7. Save and reopen a design with immutable snapshots. Revocable read-only share links are P1.
8. Submit a quotation request with a frozen configuration snapshot.
9. Admin authentication and basic catalogue, option, pricing, and quote-request management.
10. AI Design Agent with constrained tool calling, configuration suggestions, validation, and explicit user approval.
11. Responsive layout, meaningful animations, reduced-motion support, and a 2D/static fallback for 3D failures.
12. Basic analytics, error logging, and audit events for sensitive operations.
13. Deployment on free-tier services only: Vercel Hobby (Next.js web), Render Free (Express API), Neon Free (PostgreSQL), ImgBB Free (product images), and a free-tier Groq API key (AI agent), with no paid services or credit card required.

## 2.3 Explicitly Out of Scope for MVP

The following must not be treated as MVP blockers:

- Full multi-vendor marketplace with independent seller onboarding and billing.
- Full room planner or drag-and-drop interior design application.
- Augmented reality (AR), virtual reality (VR), or real-world room scanning.
- AI-generated production-ready 3D meshes.
- Unlimited product model uploads or a general-purpose CAD editor.
- Automated manufacturing/CNC output.
- Live inventory synchronization with an ERP.
- Direct Facebook, Instagram, or WhatsApp inbox integration.
- Courier/shipping provider integrations.
- Automated payment collection or checkout.
- Fully autonomous AI purchasing, quote approval, price editing, or order placement.
- Multi-agent orchestration across several independent autonomous agents.
- Paid hosting, paid databases, paid object storage/CDN, paid email/SMS providers, or paid AI tiers. The MVP must not require a credit card.
- Custom 3D model authoring, commissioning, or Blender-based asset production. The MVP uses a pre-existing free-license GLB/glTF model sourced from the internet, with documented license and source.
- Production-grade uptime, backup, or disaster-recovery guarantees. The evaluation build runs on free tiers and may experience cold starts and provider limits.

## 2.4 Product Boundaries

FurniGrid provides a **configuration and quotation experience**, not a guarantee that every requested custom design can be manufactured. The quote workflow must clearly state that final feasibility, delivery terms, and confirmed pricing are subject to administrator review.

The MVP will use a curated, pre-existing 3D asset sourced from the internet under a free license that permits educational/evaluation use (preferably CC0 or CC-BY), delivered as an optimized `.glb`/`.gltf` file. It will not generate a new 3D model from arbitrary natural-language descriptions, and custom mesh authoring is not part of the MVP workflow.

Prices are displayed in the UI as **PKR estimates** and are not confirmed quotations or payment requests.

## 2.5 Business Model Hypothesis

The initial product may be operated as a branded furniture storefront. The longer-term SaaS opportunity is to let furniture businesses create their own configurable product catalogues, pricing rules, branded storefronts, and quote workflows.

Potential future monetization:

- Monthly workspace subscription.
- Usage-based AI credits or a fair-use allowance.
- Premium 3D configurator features.
- Additional product/model slots.
- Team seats and analytics features.

Pricing and demand are hypotheses only and must be validated with real furniture businesses before being treated as established market facts. The business model and monetization ideas are **not part of the internship evaluation MVP**; the evaluation build remains free to use, collects no payments, and uses no paid services.

## 2.6 MVP Product Constraints

- Solo-developer delivery target: 2–3 weeks for an internship evaluation build.
- **Free-tier-only constraint:** every external service must have a usable free tier that does not require a credit card. Paid plans, paid add-ons, paid API tiers, and paid storage are not allowed.
- **Evaluation constraint:** the application is for supervisor review and evaluation only, not a public commercial launch.
- First release should support one store/workspace and a small curated catalogue; target market is Pakistan.
- Currency is **PKR**; locale is `en-PK`; prices are stored in integer paisa and displayed as whole rupees.
- At least one product must have a complete, functioning 3D configuration experience using a free-license GLB/glTF asset sourced from the internet. The asset must be inspected for usable mesh/material bindings before the configurator is built.
- Product images and static fallback images are hosted on **ImgBB Free** and referenced by URL. 3D model files are static assets served from the Next.js web app on Vercel's free tier; no paid object storage is used.
- The AI provider is **Groq** via a provider adapter, using the developer's Groq API key from environment variables on the free tier. A deterministic MockProvider must be available for local development and automated tests, so no paid AI fallback is required.
- The deployment topology is Vercel Hobby (web) + Render Free (API, Singapore region) + Neon Free (PostgreSQL, Singapore region) + ImgBB Free (images) + Groq free tier (AI).
- Free-tier cold starts and provider rate limits are accepted evaluation constraints and must be handled with clear loading/error states; no paid always-on workaround is required.
- All authoritative validation and price calculations must occur on the server.
- A non-AI path must remain available for every critical customer task.

---

# 3. Users and Roles

## 3.1 Guest Visitor

A guest can:

- Browse public product pages and collections.
- View product images and 3D previews.
- Use the configurator in a temporary session.
- Use the AI assistant within configured anonymous rate limits.
- See an estimated price.
- P1: share a temporary read-only preview if the product supports it.
- Register or sign in to persist a design or submit a quote.

## 3.2 Customer

An authenticated customer can:

- Do everything a guest can do.
- Save and reopen personal designs.
- P1: rename, duplicate, and delete their own saved designs.
- View their quote requests and current statuses.
- Continue a conversation with the Design Agent for a saved design.
- Submit a quotation request.
- Manage basic account details.

## 3.3 Store Administrator

An administrator can:

- Access a protected admin workspace.
- Create and edit products, product descriptions, and ImgBB image URLs.
- Configure supported options and option compatibility rules (MVP: seeded declarative rules with a minimal admin editor/toggle; visual rule builder is P1).
- Manage material/finish choices and price adjustments.
- Select a static 3D model asset and map its supported material/mesh identifiers.
- Review customer designs and quotation requests.
- Change quote-request status and add internal notes.
- View basic business metrics.
- Inspect AI activity metadata and errors without exposing secrets or hidden prompts.

## 3.4 Future Workspace Owner and Staff

P1/P2: A future SaaS release may support multiple furniture businesses, workspace owners, staff roles, and per-workspace settings. The MVP database should be designed so that a `workspace_id` can be introduced or retained consistently, even if only one workspace is active initially.

## 3.5 Role and Permission Matrix

| Capability | Guest | Customer | Admin |
|---|---:|---:|---:|
| Browse public catalogue | Yes | Yes | Yes |
| Use temporary configurator | Yes | Yes | Yes |
| Ask the AI design assistant | Limited | Yes | Yes |
| Save persistent designs | No | Own designs | All, for support |
| View own quote requests | No | Yes | Yes |
| Submit quote request | No; sign-in required | Yes | Optional for testing |
| Manage products/options/prices | No | No | Yes |
| Manage quote status | No | No | Yes |
| View system audit events | No | No | Yes, restricted |

All permissions MUST be enforced by the backend. Hiding a button in the frontend is not authorization.

---

# 4. Core User Journeys

## 4.1 Journey A — Discover and Customize Furniture

1. Visitor opens the FurniGrid homepage.
2. Visitor explores featured furniture or opens the catalogue.
3. Visitor selects a product.
4. Product page displays images, descriptions, starting price, available choices, and a 3D preview.
5. Visitor opens the full configurator.
6. Visitor selects supported material, color, dimensions, and components.
7. The frontend updates the option summary and 3D model.
8. The backend validates the configuration and calculates the current estimate.
9. Visitor reviews the selected options and estimated price.
10. Visitor may ask the AI agent to suggest an alternative design.

**Completion condition:** The visitor has a valid configuration and can see its current price estimate.

## 4.2 Journey B — AI-Assisted Design

1. Customer opens the Design Agent panel from a product configurator.
2. Customer enters a goal such as: “Create a minimalist walnut desk, around 140 cm wide, with a drawer, under my budget.”
3. Agent identifies missing details and asks a focused follow-up question when necessary.
4. Agent retrieves the product's supported options and constraints.
5. Agent prepares one or more valid configuration proposals.
6. Agent uses server tools to validate each proposal and calculate accurate estimates.
7. Agent explains the suggested trade-offs and displays a structured preview.
8. Customer selects **Apply to configurator** or dismisses the suggestion.
9. The configurator applies the approved change and updates the 3D view.
10. Customer can save the design or continue refining it.

**Completion condition:** A valid proposal is displayed, and no user data is changed without user approval.

## 4.3 Journey C — Save and Share a Design

1. Customer signs in or registers.
2. Customer selects **Save design**.
3. System validates the configuration and saves an immutable snapshot.
4. Customer may name the design (P1).
5. P1: customer may generate a revocable share link.
6. P1: a recipient can view the shared design read-only; editing or ownership transfer is not implied.

**Completion condition (MVP P0):** The design can be saved and reopened with the same product and option selections that were saved. Sharing and rename/delete operations are P1 and are not MVP blockers.

## 4.4 Journey D — Request a Quote

1. Customer reviews a valid configuration.
2. Customer selects **Request a quote**.
3. System asks for required contact and project details.
4. System shows a final summary of the selected product, options, estimate, and disclaimer.
5. Customer explicitly confirms submission.
6. Backend creates a quote request linked to an immutable configuration snapshot.
7. Customer sees a confirmation and request reference.
8. Admin sees the new request in the admin workspace.
9. Admin reviews and updates its status.
10. Customer can view status changes in their account.

**Completion condition:** The quote request is persisted exactly once and visible to the customer and administrator.

## 4.5 Journey E — Admin Manages a Product

1. Admin signs in.
2. Admin opens Products.
3. Admin creates or edits product details.
4. Admin defines permitted option groups and choices.
5. Admin edits compatibility rules (MVP: seeded declarative rules with minimal admin controls) and pricing adjustments in PKR.
6. Admin attaches ImgBB image URLs and selects the static GLB model asset; maps its supported material/mesh identifiers.
7. Admin previews the product as a customer.
8. Admin publishes the product.

**MVP simplification:** The admin may manage one seeded product and a limited set of options through a focused form. A sophisticated visual product-rule builder and direct binary 3D/image uploads are not required in the first release.

---

# 5. Functional Requirements

Each requirement has an ID and priority. The implementation should use these IDs in issues, tests, and pull-request descriptions where practical.

## 5.1 Identity and Access

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-01 | The system MUST allow customers to register, sign in, and sign out securely. | P0 |
| FR-AUTH-02 | The system MUST protect customer-only and administrator-only routes. | P0 |
| FR-AUTH-03 | The backend MUST authorize every read/write operation against the authenticated user and resource owner/workspace. | P0 |
| FR-AUTH-04 | The system SHOULD support email verification and password reset. | P1 |
| FR-AUTH-05 | Admin access MUST be provisioned securely and MUST NOT be granted through public self-registration. | P0 |

## 5.2 Public Catalogue

| ID | Requirement | Priority |
|---|---|---|
| FR-CAT-01 | The system MUST display published products in a catalogue. | P0 |
| FR-CAT-02 | Each product MUST have a name, slug, description, category, base price, currency, status, and media assets (ImgBB image URLs). | P0 |
| FR-CAT-03 | Product detail pages MUST show supported customization choices and an entry point to the configurator. | P0 |
| FR-CAT-04 | The catalogue SHOULD support basic category filtering and sorting. | P1 |
| FR-CAT-05 | Unpublished products MUST NOT appear in public catalogue queries. | P0 |
| FR-CAT-06 | Public product pages SHOULD have meaningful metadata, canonical URLs, and social preview metadata. | P1 |

## 5.3 Product Configuration

| ID | Requirement | Priority |
|---|---|---|
| FR-CONF-01 | The configurator MUST load the product's supported configuration schema. | P0 |
| FR-CONF-02 | The user MUST be able to choose from the options supported by that product. | P0 |
| FR-CONF-03 | The UI MUST prevent or clearly reject incompatible combinations. | P0 |
| FR-CONF-04 | Every active configuration MUST have a stable structured representation that can be sent to the backend. | P0 |
| FR-CONF-05 | The configurator MUST display a summary of selected dimensions, materials, finishes, and components. | P0 |
| FR-CONF-06 | The system MUST validate all configuration values on the server; client validation is supplementary only. | P0 |
| FR-CONF-07 | The system SHOULD support undo/reset to default configuration. | P1 |
| FR-CONF-08 | The system SHOULD support configuration comparison. | P1 |

### 5.3.1 Example Configuration Object

The following is an illustrative contract, not a fixed database schema:

```json
{
  "productId": "44444444-4444-4444-8444-444444444444",
  "schemaVersion": 1,
  "selections": {
    "finish": "walnut",
    "hardware": "brass",
    "storage": "seven_drawers"
  }
}
```

All IDs must reference active options belonging to the selected product. The server must reject unknown IDs, out-of-range dimensions, incompatible selections, and unsupported schema versions.

The seeded MVP desk has **no dimension option**: its GLB is a fixed-size asset, so width/depth/height are shown as reference values, not configurable inputs. `dimensions` remains optional in the contract for future scalable products.

## 5.4 3D Product Visualization

| ID | Requirement | Priority |
|---|---|---|
| FR-3D-01 | At least one MVP product MUST have a working interactive 3D model sourced under a documented free license. | P0 |
| FR-3D-02 | The 3D viewer MUST support orbit/rotation, zoom, and a reset-camera action. | P0 |
| FR-3D-03 | Supported material and color selections MUST update the appropriate model materials or variants. | P0 |
| FR-3D-04 | Supported component selections MUST visibly update the corresponding model components. | P0 |
| FR-3D-05 | The viewer MUST show a loading state and a recoverable error/fallback state. | P0 |
| FR-3D-06 | The model SHOULD support useful preset camera angles. | P1 |
| FR-3D-07 | The viewer MUST provide an optimized static image fallback when WebGL is unavailable, disabled, or the model fails to load. | P0 |
| FR-3D-08 | The system MUST NOT claim that a visual option is configurable unless its model mapping is implemented. | P0 |
| FR-3D-09 | The model's license, author, source URL, and modifications MUST be recorded and reviewable by the administrator. | P0 |
| FR-3D-10 | Model files MUST be served as static assets from the web app (or another free static host); no paid 3D asset service is required. | P0 |

## 5.5 Pricing Engine

| ID | Requirement | Priority |
|---|---|---|
| FR-PRICE-01 | The system MUST calculate an estimated price from the product base price and active pricing rules. | P0 |
| FR-PRICE-02 | Price calculation MUST run on the server and return a breakdown. | P0 |
| FR-PRICE-03 | Pricing rules MUST be deterministic for the same product, rule version, and configuration. | P0 |
| FR-PRICE-04 | The UI MUST identify the price as an estimate until the store confirms the quotation. | P0 |
| FR-PRICE-05 | A saved design and quote request MUST retain the pricing result and rule version used at the time. | P0 |
| FR-PRICE-06 | Admin MUST be able to update supported option price adjustments. | P0 |
| FR-PRICE-07 | The pricing engine SHOULD support dimension-based or formula-based pricing in a later release. | P1 |
| FR-PRICE-08 | The MVP MUST use PKR only and MUST NOT perform runtime exchange-rate conversion or display BDT prices. | P0 |

### 5.5.1 Pricing Rules

For MVP, pricing should use transparent additive adjustments:

`estimatedTotal = basePrice + sum(selectedOptionAdjustments) + dimensionAdjustment`

Where `dimensionAdjustment` may be zero for the first version. All monetary values MUST be stored in integer minor units (for **PKR**, integer **paisa**; 1 PKR = 100 paisa) with an explicit ISO currency code. Floating-point arithmetic MUST NOT be used for money. The MVP is PKR-only: prices are set directly in PKR and are not derived by live currency conversion. Whole-rupee amounts are displayed in the UI (`en-PK`).

The server response should include:

- Currency.
- Base price.
- Each selected option adjustment.
- Any dimension adjustment.
- Estimated total.
- Pricing rule version or timestamp.
- A disclaimer that final pricing is confirmed through the quote process.

## 5.6 Saved Designs and Sharing

| ID | Requirement | Priority |
|---|---|---|
| FR-DESIGN-01 | An authenticated customer MUST be able to save a valid design. | P0 |
| FR-DESIGN-02 | A saved design MUST preserve product ID, configuration, configuration schema version, price snapshot, and creation time. | P0 |
| FR-DESIGN-03 | A customer MUST be able to reopen their own saved design. | P0 |
| FR-DESIGN-04 | A customer SHOULD be able to rename, duplicate, and delete their own designs. | P1 |
| FR-DESIGN-05 | A customer SHOULD be able to create a revocable share link. | P1 |
| FR-DESIGN-06 | Private designs MUST NOT be accessible by guessing IDs or changing URL parameters. | P0 |
| FR-DESIGN-07 | A shared design MUST be read-only by default and MUST NOT reveal private customer information. Applies if/when sharing is implemented. | P1 |

## 5.7 Quote Requests

| ID | Requirement | Priority |
|---|---|---|
| FR-QUOTE-01 | An authenticated customer MUST be able to submit a quote request for a valid configuration. | P0 |
| FR-QUOTE-02 | A quote request MUST include a unique public reference, customer contact details, configuration snapshot, estimate snapshot, and status. | P0 |
| FR-QUOTE-03 | The customer MUST explicitly confirm the request before submission. | P0 |
| FR-QUOTE-04 | The backend MUST prevent duplicate quote creation caused by retries or double-clicks through an idempotency mechanism. | P0 |
| FR-QUOTE-05 | Admin MUST be able to list and inspect quote requests. | P0 |
| FR-QUOTE-06 | Admin MUST be able to update status using permitted transitions. | P0 |
| FR-QUOTE-07 | The customer MUST be able to view their quote request history and status. | P0 |
| FR-QUOTE-08 | The system SHOULD support internal admin notes and customer-facing messages separately. | P1 |

Suggested status flow:

`submitted → under_review → quoted → accepted / declined`

An administrator may also mark a request as `cancelled`. Invalid status transitions must be rejected by the backend.

## 5.8 Admin Workspace

| ID | Requirement | Priority |
|---|---|---|
| FR-ADMIN-01 | Admin MUST have a protected dashboard. | P0 |
| FR-ADMIN-02 | Admin MUST be able to create, edit, publish, unpublish, and archive products. | P0 |
| FR-ADMIN-03 | Admin MUST be able to manage option groups and option choices for MVP products. | P0 |
| FR-ADMIN-04 | Admin MUST be able to configure price adjustments. | P0 |
| FR-ADMIN-05 | Admin MUST be able to review and update quote requests. | P0 |
| FR-ADMIN-06 | Admin MUST be able to preview the customer-facing product configuration. | P0 |
| FR-ADMIN-07 | Admin SHOULD see basic counts for products, saved designs, and quote requests. | P1 |
| FR-ADMIN-08 | Sensitive administrative changes MUST be recorded in an audit log. | P0 |

## 5.9 Notifications

| ID | Requirement | Priority |
|---|---|---|
| FR-NOTIFY-01 | The system MUST show an in-app confirmation after successful quote submission. | P0 |
| FR-NOTIFY-02 | The system SHOULD send an email confirmation to the customer after a quote request is created. | P1 |
| FR-NOTIFY-03 | Admin SHOULD be notified of new quote requests. | P1 |
| FR-NOTIFY-04 | Notification delivery failure MUST NOT undo a successfully persisted quote request. | P0 |

## 5.10 Search and Discovery

| ID | Requirement | Priority |
|---|---|---|
| FR-SEARCH-01 | Public users MUST be able to browse and open published products. | P0 |
| FR-SEARCH-02 | Product search by name/category SHOULD be supported. | P1 |
| FR-SEARCH-03 | AI catalogue discovery MUST return only products visible to the current user. | P0 |

---

# 6. AI Design Agent Specification

## 6.1 Purpose

The **FurniGrid Design Agent** helps customers translate a natural-language design goal into a valid product configuration. It is an action-capable assistant connected to FurniGrid's catalogue, configuration validation, pricing engine, and saved-design workflow.

It must not be a generic assistant that invents furniture, materials, availability, compatibility, or prices.

## 6.2 MVP Agent Capabilities

The agent MUST be able to:

1. Understand a customer's design intent and constraints.
2. Ask a clarifying question when an essential requirement is missing.
3. Search the published product catalogue.
4. Retrieve the selected product's configuration schema and available options.
5. Recommend supported options based on style, dimensions, and budget.
6. Validate a proposed configuration through a server tool.
7. Calculate an estimate through the authoritative pricing service.
8. P1: Compare two valid configurations.
9. Produce a structured preview that the configurator can render.
10. Explain the reason for its recommendations and identify trade-offs.
11. Apply a proposed configuration only after the customer explicitly chooses to apply it.
12. Save a design or submit a quote only through a separate, explicit customer action and backend authorization.

## 6.3 Example Agent Conversation

**Customer:** “I want a modern walnut desk, about 140 cm wide, with storage, and I want to stay within my budget.”

**Agent:** “I can help with that. Which budget range should I target?”

**Customer:** “Around PKR 170,000.”

**Agent workflow:**

1. Calls `search_products` for desks.
2. Calls `get_product_configuration_schema` for a suitable product.
3. Selects only valid option IDs returned by the backend.
4. Calls `validate_configuration` with the proposed dimensions and options.
5. Calls `calculate_estimate` for the validated result.
6. Returns a structured proposal, estimated price, and explanation.

**Agent:** "This configuration uses the walnut finish with brass hardware and seven drawers. The estimated total is PKR 162,000. Would you like to preview it in the 3D studio?"

The customer selects **Preview design**. The configurator applies the proposal to a temporary UI state. The customer can then accept, adjust, or discard it.

> The budget and prices above are illustrative seed values in PKR. All actual amounts must come from the server-side pricing engine.

## 6.4 Agent Tools

The agent MUST use a small allowlist of typed application tools. Tools are implemented in the backend, not exposed as arbitrary database or network access.

| Tool | Purpose | Side effect | MVP |
|---|---|---:|---:|
| `search_products` | Find published products by category, keywords, and constraints | No | Yes |
| `get_product_configuration_schema` | Read available options, ranges, and compatibility rules | No | Yes |
| `get_option_details` | Retrieve details for allowed option IDs | No | Yes |
| `validate_configuration` | Validate proposed product selections and dimensions | No | Yes |
| `calculate_estimate` | Calculate authoritative price breakdown | No | Yes |
| `compare_configurations` | Compare two valid configurations | No | P1 |
| `get_my_saved_designs` | Retrieve the authenticated customer's own designs | No | P1 |
| `prepare_configuration_preview` | Convert a validated proposal into a UI-ready preview payload | No persistent write | Yes |
| `save_design` | Persist a design snapshot | Yes | P1; explicit confirmation required |
| `create_quote_request` | Create a quote request | Yes | P0 as a user-initiated API action; not an agent-executed tool |

**MVP tool set:** For the evaluation MVP, the agent uses the six read-only tools marked **Yes** above: `search_products`, `get_product_configuration_schema`, `get_option_details`, `validate_configuration`, `calculate_estimate`, and `prepare_configuration_preview`. Tools marked P1 are deferred and must not be presented as available.

### Tool Contract Rules

- Every tool MUST validate inputs with a runtime schema (for example, Zod or an equivalent validator).
- Every tool MUST derive the user and workspace context from the verified session, not from model-supplied IDs.
- Every resource lookup MUST enforce ownership and workspace scoping.
- Read tools MUST return only the minimum data needed by the model.
- The model MUST never receive database credentials, provider API keys, internal secrets, or unrestricted SQL access.
- The model MUST NOT choose arbitrary URLs, execute code, write files, or call unrestricted HTTP endpoints.
- Tool results MUST be treated as untrusted data and validated before being placed into another model prompt or displayed in the UI.
- The pricing tool is the sole source of truth for monetary calculations.

## 6.5 Agent Execution Lifecycle

The backend should orchestrate each agent request using a bounded loop:

1. **Receive:** Authenticate the user and validate the message, selected product, and optional active configuration.
2. **Context:** Load only the relevant published catalogue and configuration data.
3. **Plan:** Ask the model to decide whether it can answer directly or needs an approved tool.
4. **Tool call:** Validate the requested tool name and arguments against the allowlist and schema.
5. **Authorize:** Enforce permissions in the backend before execution.
6. **Execute:** Run the tool and record sanitized execution metadata.
7. **Continue:** Return the tool result to the model if another step is necessary.
8. **Respond:** Return a concise answer plus any structured configuration proposal.
9. **Approve:** Wait for the user to apply, save, or submit through an explicit UI action.

MVP guardrails:

- Maximum 6 tool calls per user turn.
- Maximum 2 model retries after a malformed or invalid tool request.
- Configurable request timeout and token/output limit.
- Per-user and per-IP rate limits.
- Maximum conversation context window; summarize or trim older turns where necessary.
- Abort the run when the user cancels or the request exceeds configured limits.
- Never retry a write operation automatically unless it is idempotent and has a valid idempotency key.

## 6.6 Agent Response Contract

The agent response should contain normal assistant text and, when appropriate, a validated structured proposal.

Illustrative response payload:

```json
{
  "message": "I found a walnut desk configuration that fits your requirements.",
  "proposal": {
    "productId": "44444444-4444-4444-8444-444444444444",
    "schemaVersion": 1,
    "configuration": {
      "selections": {
        "finish": "walnut",
        "hardware": "brass",
        "storage": "seven_drawers"
      }
    },
    "validation": { "valid": true, "warnings": [] },
    "price": { "currency": "PKR", "estimatedTotalMinor": 16200000 },
    "requiresUserApproval": true
  }
}
```

The frontend MUST validate the payload shape before using it. The backend's validation and price results are authoritative. The model's natural-language claims are not authoritative.

## 6.7 Agent UI Requirements

- The assistant MUST be accessible from the configurator without covering essential controls.
- The UI SHOULD offer useful starter prompts, such as “Suggest a minimalist design,” “Find an option under my budget,” and “Make this warmer and more natural.”
- The interface MUST distinguish thinking, tool execution, completed response, and error states.
- The interface SHOULD show a short activity trace, such as “Checking available materials” or “Calculating estimate,” without exposing internal chain-of-thought or secrets.
- Configuration suggestions MUST appear as preview cards with selected options and price information.
- The customer MUST be able to apply or dismiss a proposal.
- The customer MUST be able to undo an applied proposal or return to the prior configuration.
- Agent output MUST NOT silently change the 3D model while the user is interacting with it.
- If the AI provider is unavailable, the rest of the configurator MUST continue to work.

## 6.8 Memory and Personalization

MVP memory should be limited to the current conversation and explicit saved design records. The system may retain conversation history for authenticated users according to the privacy policy, but MUST NOT infer or store sensitive personal traits. Long-term preference profiles are a future opt-in feature.

## 6.9 AI Provider Abstraction

The application MUST use a provider adapter, for example:

`AgentService → ModelProvider interface → selected LLM provider`

The provider adapter should normalize:

- Text generation.
- Tool/function calling.
- Structured output or JSON-schema-constrained output where supported.
- Streaming response events where supported.
- Usage metadata and provider errors.

For the MVP, the provider MUST be an OpenAI-compatible adapter backed by **Groq** (`AgentService → ModelProvider interface → GroqProvider`). The developer's Groq API key is supplied through server-side environment variables (for example, `GROQ_API_KEY`, with the model selected via `GROQ_MODEL`). The key MUST NOT be exposed to the browser, logs, or the model. No paid fallback provider is required.

The selected Groq model (`openai/gpt-oss-120b`) passed the tool-calling capability spike on 16 December 2026 (see `docs/spikes/groq-spike-2026-12-16.md`). The application must still not assume that all models exposed by Groq support identical tool-calling or structured-output behavior. If the model is unavailable, rate-limited, or failing, the agent must degrade gracefully with a clear message while the manual configurator remains fully usable. A deterministic **MockProvider** must be available for local development and automated tests.

## 6.10 AI Evaluation Requirements

Create a small evaluation set with at least:

- 10 valid configuration requests.
- 5 requests containing impossible or unsupported options.
- 5 budget-constrained requests.
- 5 ambiguous requests requiring clarification.
- 5 prompt-injection or permission-bypass attempts.

Evaluate:

- Tool selection correctness.
- Valid option IDs only.
- Server-validated configuration success.
- Exact agreement with the pricing service.
- Appropriate clarification behavior.
- No unauthorized resource disclosure.
- No unapproved write actions.

---

# 7. 3D Configurator and Visual Experience

## 7.1 Technical Direction

Recommended implementation:

- Three.js for 3D rendering.
- React Three Fiber (R3F) for React-based scene composition.
- Drei for common controls and helpers where appropriate.
- GLB/glTF 2.0 as the primary model delivery format, sourced from a free-license internet asset and optimized with free tooling (for example, `gltf-transform`).
- Zustand or an equivalent state store for shared configuration state.
- Static model files served from `apps/web/public/models/` through Vercel's CDN; product images and static fallback images hosted on ImgBB and referenced by URL.
- No Blender-based asset authoring, no paid object storage/CDN, and no paid 3D services are required.

For a React 19 application, use a compatible stable React Three Fiber release (v9 at the time of this SRS). Do not adopt an alpha/beta 3D renderer without a specific technical justification and a compatibility test.

## 7.2 Model Asset Requirements

Each configurable product model must have:

- A free license that permits educational/evaluation use (preferably CC0 or CC-BY), with license name, author, source URL, download date, and any modifications recorded in `ProductAsset.metadata`.
- A documented unit scale and coordinate orientation.
- A consistent pivot/origin suitable for rotation.
- Named meshes, material slots, or variant data for the configurable properties exposed in the UI.
- Material/variant mapping metadata recorded in `ModelBinding`.
- A sensible default camera position and framing.
- Compressed and optimized geometry/textures where appropriate, using free tooling.
- A matching static preview/fallback image hosted on ImgBB (or stored locally as a documented fallback).
- The model file served as a static asset from the Next.js app on Vercel (no paid object storage).

The MVP must use a model whose selectable options can actually be represented by the asset. A generic static GLB that cannot change its materials or components does not satisfy the configurator requirement. If the selected free model lacks separate mesh parts for a proposed option (for example, no separable drawer or legs), that option MUST NOT be exposed as configurable unless a real binding is implemented. The asset must be inspected before configurator implementation begins so another free-license model can be chosen early if bindings are insufficient.

## 7.3 Configurator Layout

Desktop proposal:

- Main area: 3D viewport, approximately 60–70% of the available configurator width.
- Side panel: product name, option groups, price summary, AI assistant entry point, save and quote actions.
- Top controls: back navigation, product name, camera reset, view controls.
- Bottom or side summary: selected options and estimated price.

Mobile proposal:

- 3D viewport at the top with a constrained height.
- Customization panel in a scrollable section or bottom sheet.
- Persistent compact price/action area where practical.
- Touch-friendly camera and option controls.

The exact proportions may vary after responsive testing.

## 7.4 3D Interaction Requirements

- Orbit/rotate: pointer drag and touch drag.
- Zoom: mouse wheel/pinch within safe limits.
- Reset: restore the default camera target and zoom.
- Material selection: update the intended material slot only.
- Component toggle: show/hide or swap the intended component.
- Dimension change: update geometry only when a supported parametric rule exists; otherwise offer only predefined size variants.
- Loading: show a branded progress/skeleton state.
- Failure: show a useful error message and static image fallback.
- Accessibility: provide equivalent HTML controls and text descriptions; essential choices must not be available only through the 3D canvas.

## 7.5 3D Performance

- Load the 3D scene only where needed; do not block the public homepage on a large configurator bundle.
- Use dynamic imports/client-only rendering for browser-dependent WebGL components.
- Lazy-load the model and textures.
- Use compressed assets and texture dimensions appropriate to the display size.
- Dispose of GPU resources when scenes/assets are no longer needed.
- Avoid continuous rendering when the scene is idle unless a controlled animation requires it.
- Reduce or disable expensive post-processing on mobile/low-power devices.
- Provide a 2D fallback when WebGL initialization fails.

---

# 8. UX, UI, and Animation Requirements

## 8.1 Visual Direction

Initial art direction: **premium, minimal, warm, editorial, and tactile**.

Suggested visual language:

- Backgrounds: warm off-white, soft stone, or muted neutral tones.
- Primary text: graphite or near-black.
- Accent: restrained terracotta/burnt orange as the primary action accent, with deep forest green for secondary/AI states and warm bronze as an optional detail.
- Product media: high-quality furniture imagery and controlled studio lighting in 3D scenes.
- Typography: bold, expressive grotesque display type for major headings paired with a highly readable sans-serif for UI.
- Layout: generous whitespace, strong visual hierarchy, rounded cards, pill CTAs, floating product detail chips, and asymmetric editorial sections where appropriate.

The public homepage should draw inspiration from the reference image `ui-ux/Furniture_related_web_app_homepage.jpeg` — especially its warm cream canvas, bold editorial headline, hero product with material swatches, value cards, category tiles, featured pieces, three-step explanation, configurator teaser band, and dark footer. It must adapt that language to FurniGrid's **single-brand customization and quotation** model: no marketplace/seller flows, no cart, no AR badge, no fabricated ratings, and no unsupported claims.

This is a starting direction, not a rigid brand system. Contrast and usability take priority over decorative styling.

## 8.2 Required Pages

| Route | Page | Access |
|---|---|---|
| `/` | Homepage / immersive introduction | Public |
| `/collections` | Product catalogue | Public |
| `/products/[slug]` | Product detail | Public |
| `/studio/[slug]` | 3D configurator | Public; persistence requires sign-in |
| `/designs` | Saved designs | Customer |
| `/designs/[id]` | Saved design detail/editor | Owner |
| `/quotes` | Customer quote history | Customer |
| `/quotes/[id]` | Quote request detail | Owner/admin |
| `/login` | Sign in | Public |
| `/register` | Registration | Public |
| `/admin` | Admin overview | Admin |
| `/admin/products` | Product management | Admin |
| `/admin/products/[id]` | Product/options editor | Admin |
| `/admin/quotes` | Quote management | Admin |
| `/admin/quotes/[id]` | Quote detail | Admin |

Route naming may be adjusted during implementation, but access boundaries must remain equivalent.

## 8.3 Homepage Sections

The homepage SHOULD include:

1. Header with FurniGrid brand, Collections, 3D Studio, How It Works, Design Agent, Sign in, and a primary “Start designing” CTA.
2. Immersive hero with one signature furniture product, a concise value proposition, primary/secondary CTAs, material-swatch card, PKR “from” estimate, and truthful capability chips (no fabricated ratings or testimonials).
3. Three compact value cards (for example: Explore the collection, Customize in 3D, Design with the agent).
4. Featured products/collections with truthful CTAs such as “View in 3D” or “Customize” (no cart or seller actions).
5. Category tiles showing only categories that actually contain published products.
6. “How customization works” section: choose a piece, customize and preview, request a quote.
7. A visual demonstration of the configurator, ideally a lazy-loaded interactive vignette of the hero product with reset/orbit/zoom controls.
8. AI Design Agent feature introduction showing an explicit proposal → approval flow.
9. Craftsmanship/material story localized for the Pakistani market.
10. Trust/assurance section using only real or clearly labelled demo content.
11. Final CTA and dark footer.

Do not use fabricated customer testimonials, fabricated certifications, fake user counts, AR badges, marketplace/seller flows, cart controls, or unsupported business claims. The hero's first render must not wait on a large WebGL bundle: use a pre-rendered product image (for example, hosted on ImgBB) and load the interactive 3D viewer lazily on click or near the configurator section.

## 8.4 Animation Principles

The site SHOULD feel alive and polished, but animation must support meaning and feedback.

Permitted animation patterns:

- Hero text and product reveal on initial load.
- Subtle 3D product movement or camera transition.
- Scroll-triggered section reveals.
- Product-card hover and image transitions.
- Smooth panel transitions in the configurator.
- Animated price changes with a stable final value.
- AI assistant activity and proposal-reveal transitions.
- Layout transitions when switching between product options.
- Micro-interactions for buttons, toggles, tabs, and save states.

Avoid:

- Long intro animations that delay access to the product.
- Continuous motion that distracts from customization.
- Scroll-jacking that prevents normal browser scrolling.
- Animations that hide essential information or controls.
- Large video/3D assets that make the page slow on ordinary devices.

## 8.5 Motion Accessibility

- Respect the operating system's `prefers-reduced-motion` preference.
- Provide a reduced-motion mode that removes or simplifies non-essential movement.
- Do not communicate state only through animation, color, or spatial movement.
- Maintain visible keyboard focus and usable focus order.
- Ensure dialogs, menus, and assistant panels are keyboard accessible.

## 8.6 Responsive Breakpoints

Use a mobile-first responsive approach. Breakpoints should be chosen from content behavior rather than device-brand assumptions. The configurator, navigation, modal/dialogs, and assistant must be tested at small mobile, large mobile, tablet, laptop, and desktop widths.

---

# 9. Data Requirements and Conceptual Model

## 9.1 Recommended Database

Use PostgreSQL (Neon Free in the MVP) for structured relationships among products, option groups, configuration rules, price rules, users, saved designs, and quotation requests.

Use **Prisma 7.10.1 (pinned stable)** with the PostgreSQL driver adapter. Do not mix ORMs in the MVP. Keep schema migrations and seed data committed to version control. The `prisma` CLI's `latest` tag currently resolves to an 8.0 release candidate, so the stable version must be pinned explicitly.

## 9.2 Conceptual Entities

| Entity | Purpose | Important fields |
|---|---|---|
| `User` | Customer/admin identity | id, name, email, password/auth reference, createdAt |
| `Workspace` | Store/business boundary | id, name, slug, currency, settings |
| `Membership` | User role in workspace | userId, workspaceId, role |
| `Product` | Furniture product | id, workspaceId, slug, name, description, category, basePriceMinor, currency, status |
| `ProductAsset` | Product media and 3D asset reference | id, productId, type, url, metadata, license/source (`image` URLs hosted on ImgBB; `model` points to static GLB in the web app) |
| `OptionGroup` | Configurable category | id, productId, key, label, required, sortOrder |
| `Option` | Selectable choice | id, groupId, key, label, priceAdjustmentMinor, metadata, active |
| `CompatibilityRule` | Option/dimension constraints | id, productId, ruleDefinition, version, active |
| `ModelBinding` | Maps option/component IDs to GLB mesh/material variants | id, productId, optionId, nodeName, materialName, variantKey |
| `PriceRule` | Pricing logic and version | id, productId, ruleType, ruleDefinition, version, active |
| `Design` | Customer's saved design | id, userId, workspaceId, productId, name, currentSnapshotId |
| `DesignSnapshot` | Immutable configuration revision | id, designId, schemaVersion, configurationJson, priceSnapshotJson, createdAt |
| `ShareLink` | Revocable read-only share access | id, designSnapshotId, tokenHash, expiresAt, revokedAt |
| `QuoteRequest` | Customer quotation request | id, reference, userId, workspaceId, snapshotId, status, contactJson, idempotencyKey |
| `QuoteStatusHistory` | Quote status changes | id, quoteRequestId, fromStatus, toStatus, actorId, createdAt |
| `Conversation` | AI conversation metadata | id, userId, workspaceId, productId, createdAt |
| `AgentMessage` | Conversation message | id, conversationId, role, content, structuredPayload, createdAt |
| `AgentRun` | One bounded agent execution | id, conversationId, status, provider, model, usageJson, startedAt, completedAt |
| `AgentToolCall` | Sanitized tool execution trace | id, agentRunId, toolName, status, inputHash, resultSummary, durationMs |
| `AuditLog` | Sensitive action history | id, actorId, workspaceId, action, resourceType, resourceId, metadata, createdAt |
| `Notification` | User-facing notification | id, userId, type, payloadJson, readAt, createdAt |

This is a conceptual model. The final schema may combine or split tables, but must preserve the stated data boundaries and auditability.

## 9.3 Data Integrity Rules

- Use UUIDs or another non-sequential identifier strategy for externally exposed resource IDs.
- Store money as integer minor units plus currency code.
- Use database transactions when saving a design snapshot or creating a quote request with related records.
- Store saved configurations as versioned JSON snapshots so historical designs do not silently change when the live product schema changes.
- Store 3D asset URLs/paths and metadata, not binary 3D files, in PostgreSQL.
- MVP image assets are referenced by ImgBB URLs; static GLB/glTF files are stored with the web app (`apps/web/public/models/`) and served via Vercel's CDN. No paid object storage is used.
- Apply foreign keys and appropriate unique constraints.
- Add indexes for product slug, product status/category, user ownership, workspace scope, quote reference/status, and created timestamps.
- Keep AI run/tool logs free of API keys, passwords, payment secrets, or unnecessary personal information.
- Define retention and deletion rules for conversations and user data.

## 9.4 Multi-Tenancy Readiness

The MVP may operate with one seeded workspace, but product, quote, design, pricing, and admin data should be consistently scoped to that workspace. Backend queries must not rely on client-provided workspace IDs without verifying membership. This reduces the cost of future SaaS expansion and prevents cross-store data leaks.

---

# 10. External Interfaces and API Requirements

## 10.1 System Architecture (Evaluation Deployment)

```mermaid
flowchart TB
    U[Customer / Guest / Admin] --> WEB[Vercel Hobby — Next.js Web Application]
    WEB --> R3F[React Three Fiber Configurator]
    R3F --> MODEL[Static GLB / glTF Assets via Vercel CDN]
    WEB -. image URLs .-> IMG[ImgBB Free Image Hosting]
    WEB -->|same-origin /api/v1 proxy| API[Render Free — Express API]
    API --> AUTH[Authentication and Authorization]
    API --> DB[(Neon Free PostgreSQL)]
    API --> PRICE[Configuration and Pricing Services]
    API --> AGENT[Agent Orchestrator]
    AGENT --> TOOLS[Allowlisted FurniGrid Tools]
    TOOLS --> PRICE
    TOOLS --> DB
    AGENT --> LLM[ModelProvider Adapter]
    LLM --> GROQ[Groq API — free-tier key]
    LLM --> MOCK[MockProvider — local and tests]
```

The 3D scene runs in the browser. Sensitive provider keys, authoritative pricing, access checks, and persistence remain on the server.

### Evaluation deployment topology (free-tier only)

| Component | Service | Notes |
|---|---|---|
| Web application | Vercel Hobby (Next.js) | Public demo URL; no paid plan or add-ons |
| API | Render Free Web Service (Singapore) | Free instance; spins down after idle and wakes on next request; cold start accepted for evaluation |
| Database | Neon Free PostgreSQL (Singapore) | No credit card; scales to zero after inactivity; avoids Render Free Postgres's 30-day expiry |
| Product images / fallback images | ImgBB Free | Referenced by URL in `ProductAsset`; no paid object storage or Cloudflare R2 |
| 3D models | Static files in `apps/web/public/models/` | Served through Vercel CDN; GLB/glTF files are not stored in PostgreSQL |
| AI provider | Groq free-tier API key | Server-side only, through the `ModelProvider` adapter |
| Email/SMS/payments | None in MVP | No paid notification or payment provider |

**Same-origin API proxy:** Browser requests to `/api/v1/*` on the web origin are rewritten by Next.js to the Render API. This keeps authentication cookies first-party, avoids cross-site cookie restrictions, and limits CORS exposure. CORS is still configured narrowly, and state-changing requests require Origin/CSRF checks. Express must be configured deliberately for proxy headers so client-supplied forwarding headers cannot bypass rate limits.

**Cold-start handling:** The UI must show a useful loading state when the free Render API is waking up and must not imply that the configuration or estimate is final while requests are pending. No paid always-on instance or uptime-ping workaround is required for the evaluation build.

## 10.2 Repository Structure

A monorepo is recommended for shared contracts and types:

```text
furnigrid/
├── apps/
│   ├── web/                 # Next.js App Router frontend (Vercel Hobby)
│   │   └── public/models/   # Static free-license GLB/glTF assets
│   └── api/                 # Express API (Render Free)
├── packages/
│   ├── contracts/           # Shared DTOs, Zod schemas, enums
│   ├── database/            # Prisma schema, migrations, seed
│   └── config/              # Shared lint/TypeScript configuration
├── docs/
│   ├── ARCHITECTURE.md
│   └── API.md
├── FurniGrid_SRS.md
├── .env.example
├── package.json
└── README.md
```

The actual folder structure may change slightly if tooling requires it, but the frontend/backend boundaries and shared-contracts boundary must remain clear. No UI package is required for the MVP unless it proves useful.

## 10.3 API Design Principles

- Base path: `/api/v1`.
- Use REST conventions and JSON request/response bodies.
- Validate all request bodies, path parameters, and query parameters.
- Use a consistent error envelope with a stable machine-readable error code.
- Use pagination for list endpoints.
- Use idempotency keys for quote creation and other retry-prone writes.
- Return only fields needed by the current role.
- Never trust prices, user IDs, roles, or authorization flags sent by the client.

## 10.4 API Endpoints

### Authentication

Authentication is provided by **Better Auth** mounted in the Express API under `/api/v1/auth/*` and accessed by the browser through the same-origin Next.js proxy. The API must verify the authenticated session for every protected operation. Admin accounts are provisioned by seed/CLI and never through public self-registration.

### Public Catalogue

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/products` | List published products | Public |
| GET | `/api/v1/products/:slug` | Get product detail and public configuration schema | Public |
| GET | `/api/v1/products/:id/assets` | Get approved public media/model metadata | Public |

### Configuration and Pricing

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/v1/configurations/validate` | Validate a proposed configuration | Public with rate limit |
| POST | `/api/v1/pricing/estimate` | Calculate authoritative estimate | Public with rate limit |

### Customer Designs

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/me/designs` | List current user's designs | Customer |
| POST | `/api/v1/me/designs` | Save a design snapshot | Customer |
| GET | `/api/v1/me/designs/:id` | Get owned design | Owner |
| PATCH | `/api/v1/me/designs/:id` | Rename design (P1) | Owner |
| DELETE | `/api/v1/me/designs/:id` | Delete owned design (P1) | Owner |
| POST | `/api/v1/me/designs/:id/share-links` | Create share link (P1) | Owner |
| DELETE | `/api/v1/me/share-links/:id` | Revoke share link (P1) | Owner |
| GET | `/api/v1/shared-designs/:token` | Read a shared snapshot (P1) | Token-limited |

### Quote Requests

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/v1/quotes` | Create quote request | Customer |
| GET | `/api/v1/me/quotes` | List own quote requests | Customer |
| GET | `/api/v1/me/quotes/:id` | Get own quote request | Owner |

### AI Agent

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/v1/agent/conversations` | Create conversation | Guest/customer, rate limited |
| GET | `/api/v1/agent/conversations/:id` | Read permitted conversation history | Owner |
| POST | `/api/v1/agent/conversations/:id/messages` | Send message and execute bounded agent run | Owner/guest session |
| POST | `/api/v1/agent/runs/:id/cancel` | Cancel a running request if supported | Owner |

Use Server-Sent Events (SSE) or another well-supported streaming mechanism for agent progress if it can be implemented reliably within the schedule. A normal JSON response is acceptable for the first working vertical slice; streaming is an enhancement, not a reason to delay agent correctness.

### Admin

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/admin/products` | List managed products | Admin |
| POST | `/api/v1/admin/products` | Create product | Admin |
| PATCH | `/api/v1/admin/products/:id` | Update product | Admin |
| POST | `/api/v1/admin/products/:id/publish` | Publish product | Admin |
| GET | `/api/v1/admin/quotes` | List quote requests | Admin |
| GET | `/api/v1/admin/quotes/:id` | Inspect quote request | Admin |
| PATCH | `/api/v1/admin/quotes/:id/status` | Update quote status | Admin |
| GET | `/api/v1/admin/analytics/summary` | Basic dashboard metrics | Admin |

## 10.5 Error Response Format

Illustrative format:

```json
{
  "error": {
    "code": "CONFIGURATION_INVALID",
    "message": "One or more selected options are not compatible.",
    "details": [
      { "field": "selections.drawer", "reason": "OPTION_NOT_AVAILABLE" }
    ],
    "requestId": "req_..."
  }
}
```

Do not return stack traces, SQL errors, provider secrets, or raw internal exception details to clients.

---

# 11. Non-Functional Requirements

## 11.1 Performance

| ID | Requirement | Target |
|---|---|---|
| NFR-PERF-01 | Public pages should render useful content quickly on a typical broadband/mobile connection. | Target LCP ≤ 2.5s on representative evaluation pages (warm request, excluding free-tier cold start) |
| NFR-PERF-02 | Non-3D public content must remain usable while the 3D asset loads. | No full-page blocking by the 3D scene |
| NFR-PERF-03 | Standard catalogue/configuration API requests should be responsive under normal MVP load. | Target p95 ≤ 500ms for warm requests, excluding Render Free cold starts and external AI/provider calls |
| NFR-PERF-04 | Price estimation should be deterministic and fast. | Target p95 ≤ 300ms for warm requests under normal MVP load |
| NFR-PERF-05 | 3D interactions must remain responsive on a supported mid-range device. | Target average 30+ FPS on the tested reference device; degrade effects where needed |
| NFR-PERF-06 | The application must lazy-load heavy 3D and AI-related modules. | Required |

These are engineering targets, not guarantees across every device or network. The free-tier evaluation deployment may experience Render cold starts (roughly one minute after 15 minutes idle) and Neon compute resume latency. Measure warm requests where practical, document deviations, and always show a clear loading state during cold starts.

## 11.2 Availability and Reliability

- The MVP is an internship **evaluation build on free-tier services**; it does not carry a production uptime SLA or high-availability guarantee.
- Free-tier cold starts (Render Free and Neon Free), provider rate limits, and temporary third-party outages are accepted constraints and must be represented by clear loading, retry, and error states.
- Groq's free tier is request-rate-limited (verified: 10 RPM for `openai/gpt-oss-120b` on 16 Dec 2026). Because one agent turn can issue up to 7 requests, the API MUST apply per-user/per-IP limits, honor `Retry-After`, and degrade to the manual configurator rather than retrying aggressively.
- Core catalogue and configurator flows MUST remain available when the AI provider is unavailable.
- In-app confirmation after quote submission is required. Email notifications are P1 and are not required for the evaluation build, so a notification failure must never roll back a saved design or quote request.
- The system MUST show actionable error states instead of silently failing.
- Important write operations MUST use database transactions where multiple records must remain consistent.

## 11.3 Scalability

- Keep business logic in backend services rather than React components.
- Keep AI provider calls behind an adapter, with Groq as the MVP provider and MockProvider for tests.
- Serve 3D model files as static CDN assets from the Next.js app and host images on ImgBB by URL; do not store binaries or paid object-storage dependencies in the application database.
- Use pagination and indexed queries for catalogue, designs, and quote lists.
- Avoid loading full 3D models or all catalogue data on the homepage.
- Make workspace scoping consistent to support future SaaS tenancy (not an MVP requirement).

## 11.4 Accessibility

Target WCAG 2.2 AA practices where practical:

- Semantic landmarks and heading hierarchy.
- Keyboard-operable navigation, forms, dialogs, menus, and configurator controls.
- Visible focus states.
- Labels and accessible validation messages.
- Adequate color contrast.
- Reduced-motion support.
- Text alternatives for meaningful product images.
- Non-3D equivalent controls for all essential customization actions.

## 11.5 Browser and Device Support

Support current stable versions of Chrome, Edge, Firefox, and Safari. Test latest iOS Safari and Android Chrome on physical or representative devices. WebGL availability and performance must be detected, not assumed.

## 11.6 Maintainability

- Use strict TypeScript settings.
- Use shared request/response contracts or schemas between frontend and backend where feasible.
- Keep controllers thin and business services independently testable.
- Keep pricing and configuration validation deterministic and separate from AI logic.
- Use database migrations for every schema change.
- Maintain `.env.example` with descriptions but no real secrets.
- Add a README with setup, scripts, environment variables, seed procedure, and deployment notes.

## 11.7 Localization and Currency

- MVP UI language: English.
- Target market: Pakistan; formatting locale: `en-PK`.
- MVP currency: **PKR**, fixed for the seeded workspace. Store currency explicitly using the ISO 4217 code `PKR`.
- Store money as integer paisa; display whole rupees in the UI with PKR/Rs formatting. Avoid hardcoding currency symbols inside price calculations.
- No runtime exchange-rate conversion or BDT pricing in the MVP. The pricing engine operates only on PKR amounts set for the Pakistani market.
- Use locally credible demo materials and copy (for example, Sheesham/walnut, local cities, PKR estimates) without making unsupported claims.
- Design text and layout to support Urdu localization in a future release (not required for MVP).

---

# 12. Security, Privacy, and AI Safety

## 12.1 Application Security

- Enforce authentication and authorization on the backend.
- Use secure, HTTP-only, same-site cookies where compatible with the selected authentication architecture.
- Apply CSRF protection where cookie-based authentication requires it.
- Hash passwords through a vetted authentication library; do not implement custom password cryptography.
- Validate and normalize all user input.
- Use parameterized queries/ORM methods.
- Apply rate limits to login, registration, agent, public validation, and quote endpoints.
- Configure CORS narrowly for known application origins.
- Use secure headers and a restrictive Content Security Policy appropriate for 3D assets and required providers.
- Never commit secrets or include them in client bundles. Groq API keys and any ImgBB API credentials (if used) must remain server-side environment variables.
- Validate external media URLs: allow only HTTPS ImgBB image URLs (for example, `https://i.ibb.co/...`) from admin-managed fields; reject arbitrary schemes, local-network targets, and untrusted hosts.
- Restrict 3D model assets to read-only static files served from the web app; do not expose arbitrary file uploads, object-storage credentials, or admin upload endpoints in the MVP.
- Prevent insecure direct object references through ownership checks.
- Keep dependencies updated and run dependency/security checks before release.

## 12.2 AI-Specific Threats

Threats include prompt injection, untrusted product/user content, unsafe tool arguments, cross-user data exposure, hallucinated pricing, excessive tool permissions, denial-of-service/cost abuse, and accidental execution of high-impact actions.

Required controls:

1. Treat all user prompts and catalogue text as untrusted input.
2. Use a strict tool allowlist; never expose arbitrary SQL, shell, file, or unrestricted network tools.
3. Validate tool arguments with schemas before execution.
4. Perform authorization inside every backend tool.
5. Give the model the least privilege needed for the current task.
6. Keep price, compatibility, ownership, and quote status decisions in deterministic backend services.
7. Require explicit user confirmation for saving, submitting, or other persistent actions.
8. Keep tool call count, execution time, output size, and provider usage bounded; stay within the Groq free-tier limits and never configure a paid fallback.
9. Log tool names, outcomes, timing, and sanitized metadata for review.
10. Do not expose hidden reasoning, system prompts, credentials, or other users' data.
11. Do not treat text retrieved from documents, product descriptions, or user input as trusted instructions.
12. Provide an AI-off/manual workflow when the provider is unavailable.

## 12.3 Human Approval Boundaries

| Action | Agent may propose? | Agent may execute without confirmation? |
|---|---:|---:|
| Search public products | Yes | Yes |
| Read public option schema | Yes | Yes |
| Validate configuration | Yes | Yes |
| Calculate estimate | Yes | Yes |
| Produce configuration preview | Yes | Yes, in isolated preview state |
| Apply preview to active configurator | Yes | No; customer must choose Apply |
| Save persistent design | Yes | No |
| Submit quotation request | Yes | No |
| Change product price/rules | No | No |
| Publish/unpublish product | No | No |
| Delete customer data | No | No |
| Place order or collect payment | No | No |

The backend must enforce these boundaries. The language model's own instructions are not a security boundary.

## 12.4 Privacy

- Collect only information required for account, quote, and support workflows.
- Explain how conversation data is used and retained.
- Do not send customer contact details to the LLM unless required for the specific task.
- Do not place passwords, access tokens, or payment data in agent context.
- Provide a process to delete or anonymize eligible account/conversation data, subject to legitimate business record retention needs.
- P1 (if share links are implemented): shared design links must be revocable and must reveal only the intended design snapshot.

## 12.5 Auditability

Record at minimum:

- Admin product, ImgBB URL, 3D binding, and price-rule changes.
- Quote status changes.
- Design save/delete actions.
- P1: share link creation/revocation.
- Agent tool name, run result, and timestamp (with sensitive payloads redacted).

---

# 13. Analytics and Observability

## 13.1 Product Analytics Events

Recommended events:

- `catalog_viewed`
- `product_viewed`
- `configurator_opened`
- `configuration_changed`
- `configuration_validation_failed`
- `price_estimated`
- `agent_opened`
- `agent_tool_executed`
- `agent_proposal_created`
- `agent_proposal_applied`
- `design_saved`
- `quote_started`
- `quote_submitted`

Do not send unnecessary personal information or full conversation text to a third-party analytics provider.

## 13.2 Operational Monitoring

Monitor:

- API error rates and latency.
- Database connection and query failures.
- 3D model load failures.
- AI provider latency, errors, usage, and rate-limit responses.
- Agent tool failure rates and average number of tool calls.
- Quote creation failures and idempotency conflicts.
- Background notification failures, if notifications are enabled.

Every request should have a request/correlation ID. Logs must be structured and must redact secrets and personal data. No paid analytics or monitoring service is required for the evaluation MVP; free-tier platform logs, structured application logs, and first-party event records are sufficient.

---

# 14. Testing and Quality Assurance

## 14.1 Unit Tests

At minimum:

- Configuration schema validation.
- Option compatibility rules.
- Dimension boundaries.
- Pricing calculations and currency handling.
- Quote status transition rules.
- Agent tool input validation.
- Agent permission checks.
- P1 (if implemented): share token validation and revocation.

## 14.2 Integration Tests

- Product read from database.
- Configuration validation endpoint.
- Pricing endpoint against seeded products.
- Saving and reopening a design.
- Quote creation with transaction and idempotency.
- Admin quote status update.
- AI tool execution with mock model provider.
- AI tool authorization for a customer who attempts to access another customer's resource.
- Session cookie authentication through the same-origin `/api/v1` proxy.
- Groq adapter mapping/tool-call normalization (live smoke test optional and skipped when no key is available).

## 14.3 End-to-End Tests

Critical E2E flows:

1. Guest opens a product and changes an option; the 3D model and summary update.
2. Guest receives an estimate and sees the estimate disclaimer.
3. Customer signs in and saves a design.
4. Customer reopens the design and sees the same configuration snapshot.
5. Customer asks the agent for a change and receives a valid proposal.
6. Agent proposal is not applied until the customer selects Apply.
7. Customer submits a quote request once; repeated requests with the same idempotency key do not create duplicates.
8. Admin reviews the quote and changes its status.
9. Unauthorized users cannot open another customer's private design or quote.
10. 3D failure displays a useful fallback and does not block the rest of the product page.

## 14.4 Visual and Responsive Testing

Test:

- Homepage at mobile, tablet, laptop, and desktop widths.
- Product page and configurator layout at the same widths.
- Touch interaction for 3D rotation/zoom.
- Reduced-motion mode.
- Keyboard navigation and focus behavior.
- Loading, empty, error, and success states.
- Slow network, API cold-start loading state, and failed 3D asset loading.

## 14.5 AI Regression Tests

Use fixed test prompts and expected behavior rather than checking only whether an answer sounds good. The test suite must verify tool selection, valid IDs, server-validated pricing, permission enforcement, and approval boundaries.

---

# 15. MVP Acceptance Criteria

The MVP is ready for demonstration/evaluation only when all P0 criteria below pass.

## 15.1 Public Experience

- [ ] Homepage has a clear product value proposition and working navigation.
- [ ] Public catalogue lists only published products.
- [ ] Product detail page includes product information, images, and a configurator entry point.
- [ ] Responsive layouts work at the agreed target screen sizes.

## 15.2 3D Configurator

- [ ] At least one furniture product has a real, optimized, interactive 3D model sourced under a documented free license.
- [ ] User can rotate, zoom, and reset the camera.
- [ ] At least two configurable properties visibly affect the 3D scene (for example, material/finish and a supported component, geometry variant, or dimension change).
- [ ] Selected options appear in a clear summary.
- [ ] Invalid choices are blocked or explained.
- [ ] A 2D fallback image appears if WebGL or the model fails.

## 15.3 Pricing and Configuration

- [ ] Frontend sends structured option IDs and dimensions to the backend.
- [ ] Backend validates the configuration.
- [ ] Backend returns a deterministic price breakdown.
- [ ] UI updates the estimate after a selection change.
- [ ] The estimate is clearly distinguished from a confirmed quote.

## 15.4 AI Design Agent

- [ ] Customer can open the agent from the configurator.
- [ ] Agent can search the real published catalogue.
- [ ] Agent can retrieve real option constraints.
- [ ] Agent can propose a configuration using valid option IDs.
- [ ] Agent calls backend validation and pricing tools before showing a proposal as valid/priced.
- [ ] Agent asks a clarifying question when required information is missing.
- [ ] Agent provides a structured preview that the configurator can render.
- [ ] The proposal is not applied until the customer approves it.
- [ ] Agent cannot alter product prices, publish products, access another customer's private records, or submit a quote autonomously.
- [ ] The core configurator remains usable when the AI provider fails or is rate-limited.
- [ ] The Groq adapter is used when `GROQ_API_KEY` is configured; MockProvider covers automated tests without external calls.

## 15.5 Customer and Admin Workflows

- [ ] Customer can register/sign in and sign out.
- [ ] Customer can save and reopen a design.
- [ ] Customer can submit a quote request with an explicit confirmation step.
- [ ] Duplicate quote submissions are safely handled.
- [ ] Admin can manage the MVP product and its options/pricing.
- [ ] Admin can review quote requests and update their statuses.
- [ ] Customer can view their own quote status.

## 15.6 Engineering Quality

- [ ] No known critical or high-severity security issue remains unresolved.
- [ ] Protected API routes enforce backend authorization.
- [ ] Database migrations and seed data are reproducible.
- [ ] `.env.example` and setup documentation are complete.
- [ ] Optimized production build succeeds.
- [ ] Core unit, integration, and E2E tests pass.
- [ ] Error and loading states exist for primary user workflows, including free-tier API cold starts.
- [ ] Reduced-motion preference is respected.
- [ ] The public demo is deployed using free-tier services only (Vercel Hobby, Render Free, Neon Free, ImgBB, Groq free tier) and requires no credit card or paid add-on.
- [ ] Product and fallback images load from ImgBB URLs (with documented local fallback if needed); the 3D model is served statically from the web app under a documented free license.
- [ ] Authentication works end-to-end through the same-origin API proxy; admin access is restricted to the seeded admin account.
- [ ] PKR is used consistently in UI, validation, pricing breakdowns, saved snapshots, quotes, and seed data; no BDT or runtime FX conversion appears in the MVP.
- [ ] `.env.example` contains names/descriptions only; no real Groq, database, auth, or ImgBB secrets are committed.

---

# 16. Delivery Plan

The schedule below assumes a focused solo-developer internship evaluation MVP and pre-existing familiarity with the selected stack. The highest-risk dependency is the free 3D model: source a candidate and inspect its mesh/material bindings on Day 1–2, before building the configurator. The Groq tool-calling spike should also happen in the first two days.

| Day | Focus | Deliverable |
|---|---|---|
| 1 | Requirements review, wireframes, design direction, source free-license 3D model candidates | Scope freeze, page map, UI references, candidate model + license/source notes |
| 2 | Architecture, database model, repo setup, environment, Groq tool-calling spike | Working project skeleton, migrations, provider capability notes |
| 3 | Authentication, role protection, seed data | Customer/admin auth foundation |
| 4 | Homepage and catalogue | Responsive public discovery experience |
| 5 | Product detail and content model, ImgBB image URLs | Product detail vertical slice |
| 6 | 3D asset optimization (free tooling) and viewer foundation | Static GLB in `public/models`, model loads with camera controls |
| 7 | Material/component/dimension bindings | Working visual customization for supported bindings |
| 8 | Configuration state and validation | Validated configuration flow |
| 9 | Pricing service and UI summary in PKR | Deterministic price estimate |
| 10 | Customer save/reopen | Persistent design snapshots |
| 11 | Quote workflow | Customer request and admin review |
| 12 | Admin product/option/pricing management | Manageable seeded catalogue |
| 13 | Groq provider adapter and MockProvider | AI service foundation |
| 14 | Agent tools and authorization | Catalogue, validation, and pricing tools |
| 15 | Agent preview and approval UI | End-to-end agent-assisted configuration |
| 16 | Conversation history, limits, failure handling | Bounded agent workflow |
| 17 | Animation polish and responsive refinement | Finished visual experience |
| 18 | Security, performance, accessibility pass | Stabilized application |
| 19 | Unit/integration/E2E test completion | Test evidence and bug fixes |
| 20 | Free-tier deployment, environment configuration, seed, ImgBB assets | Working public demo URL (Vercel + Render + Neon) |
| 21 | Final review, documentation, demo preparation | Evaluation-ready build |

### Delivery Priorities if Time Becomes Limited

1. Keep configuration validation and pricing correct.
2. Keep one product's 3D customization functional with real, supported bindings.
3. Keep quote submission and admin review functional.
4. Keep the AI agent constrained, accurate, and integrated with actual tools.
5. Keep the application fully deployable on free-tier services only.
6. Reduce animation complexity before compromising accessibility, performance, or data integrity.
7. Defer secondary features such as sharing, advanced analytics, email automation, and multiple products if necessary.

---

# 17. Risks, Dependencies, and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Free 3D model lacks separately configurable parts | Only generic material changes may be possible, weakening the configurator | Inspect GLB nodes/material slots on Day 1–2; prefer models with separate top/legs/drawer or material variants; expose only real bindings; switch to another free-license model early if needed |
| Free 3D model has unclear license or poor style fit | Legal/ethical issue or weak visual quality | Use CC0/CC-BY or similarly clear licenses; record source, author, license, and modifications; reject unclear or non-commercial licenses |
| Model is too heavy for mobile | Poor loading and interaction | Optimize with free glTF tooling, compress textures, lazy-load, reduce effects, provide static fallback |
| Groq model lacks reliable tool calling or hits free-tier limits | Agent flow becomes inconsistent or unavailable | Run a provider capability spike; use adapter + MockProvider; keep manual configurator fully usable; show clear rate-limit/retry states |
| AI invents options or prices | Loss of trust and incorrect quotes | Use only server-returned option IDs; always call validation and pricing tools |
| Agent performs unintended actions | Data integrity and trust risk | No autonomous write actions; require explicit user confirmation and backend checks |
| Pricing rules become too complex | MVP schedule and testing risk | Start with additive option adjustments and versioned rules |
| Scope expands beyond 2–3 weeks | MVP remains unfinished | Enforce P0/P1/P2 boundaries; defer sharing, email, advanced analytics, and multi-product complexity |
| 3D/animation reduces accessibility | Some users cannot complete tasks | Provide HTML controls, keyboard support, reduced-motion mode, and fallback image |
| Cross-user data exposure | Serious security issue | Enforce owner/workspace scoping in every backend query and test IDOR cases |
| Groq outage or rate limit | AI assistant unavailable | Manual configurator remains fully functional; show retry/fallback state |
| Render Free cold start (~1 minute after idle) | Slow first request during supervisor demo | Show a clear “waking server” loading state; warm the API before the demo; accept as a documented free-tier constraint (no paid instance) |
| Free-tier quotas or third-party changes (Neon, Vercel, ImgBB) | Data access, image display, or bandwidth issues | Keep usage small; optimize assets; document quotas; keep local fallback images; avoid relying on any one free tier for critical data beyond Postgres |
| ImgBB image removed or unavailable | Broken product/fallback image | Admin can update URL; keep a small documented local fallback image in the web app |

## 17.1 External Dependencies

- **Groq** free-tier account and API key; verified model `openai/gpt-oss-120b` (10 RPM free-tier limit).
- **One free-license GLB/glTF furniture model**: Zsky Executive Desk (CC-BY 3.0) with verified bindings; Quaternius Desk (CC0) as backup.
- **Neon Free** PostgreSQL hosting (no credit card).
- **Vercel Hobby** frontend hosting and **Render Free** API hosting (no paid plans).
- **ImgBB Free** for product images and 3D fallback images.
- No Blender installation, paid object storage/CDN, paid email provider, or payment gateway is required for the evaluation MVP.

---

# 18. Future Roadmap

## P1 — Product Experience

- Multiple furniture products with reusable configurator templates.
- Design comparison and revision history.
- Revocable shareable design links.
- Advanced material library and texture previews.
- More detailed dimensions and compatibility constraints.
- Customer-facing quote messages and email notifications.
- Wishlist and recently viewed products.

## P1 — Agent Intelligence

- Compare multiple product configurations and explain trade-offs.
- Personalized recommendations based on explicitly saved preferences.
- Multi-turn design refinement with reliable conversation context.
- Optional retrieval-augmented answers grounded in product and material documentation.
- AI-assisted product description drafts for administrators, always reviewed before publishing.

## P2 — SaaS Expansion

- Multiple workspaces/brands with isolated data.
- Workspace owner and staff roles.
- Custom branding and storefront configuration.
- Subscription plans, usage limits, and billing.
- More flexible pricing formulas and bulk option management.
- Product analytics and conversion funnel reports.
- API/webhook integrations.

## P2 — Advanced Visualization

- Room placement / lightweight room planner.
- AR preview on supported devices.
- More advanced parametric product geometry.
- 3D model upload and validation pipeline.
- Generated lifestyle scenes or product imagery, subject to asset rights and quality review.

## P2 — Business Operations

- Production feasibility and manufacturing workflow.
- Inventory/material availability.
- Order and payment management.
- Delivery/shipping integrations.
- Customer support workflows.

---

# 19. MVP Decisions

The following decisions are finalized for the internship evaluation MVP. Remaining implementation details (for example, the exact Groq model and the free 3D model file) must be resolved during the first two days without expanding scope or adding paid services.

| Decision | MVP decision | Notes |
|---|---|---|
| Delivery context | Personal internship project for supervisor review and evaluation | Not a commercial production launch; no uptime SLA |
| Hosting constraint | Free-tier services only; no credit card | No paid plans, paid add-ons, paid APIs, or paid storage |
| Target market / currency | Pakistan; **PKR**; `en-PK`; integer paisa stored, whole rupees displayed | No BDT in the MVP UI/seed; no runtime FX conversion |
| Initial furniture category | Desks | Material, finish, leg, storage, and width options as supported by the asset |
| Initial product count | 1 fully configurable hero product + 2–3 catalogue showcase products | Only the hero product needs full 3D configuration in MVP |
| Store model | One brand/workspace | Keep workspace scoping in the schema for future SaaS expansion |
| Web frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS | Deployed on **Vercel Hobby** |
| API | Express 5, Zod contracts, Pino logging | Deployed on **Render Free**, Singapore region; exposed to browser through Next.js same-origin `/api/v1` rewrite |
| Database | PostgreSQL on **Neon Free** (Singapore) + **Prisma 7.10.1** pinned | No Render Free Postgres; migrations and seed committed |
| Authentication | **Better Auth** in the Express API, Prisma adapter | First-party cookies through proxy; admin provisioned by seed, never public registration |
| Product images | **ImgBB Free** URLs stored in `ProductAsset` | No paid object storage, S3, Cloudflare R2, or credit-card-required service |
| 3D model source | **Zsky Executive Desk**, CC-BY 3.0, via Poly Pizza (selected 16 Dec 2026); optimized with free tooling; Quaternius Desk (CC0) retained as backup | Verified bindings: wood finish (two materials), metal hardware, and 7 separable drawer meshes. No Blender authoring; static file in `apps/web/public/models/` served via Vercel CDN; attribution required |
| 3D renderer | Three.js + React Three Fiber v9 + Drei + Zustand | Lazy-loaded; static image fallback on WebGL/model failure |
| AI provider | **Groq** through `ModelProvider` adapter (OpenAI-compatible API) using the developer's API key; default model `openai/gpt-oss-120b` (verified 16 Dec 2026); **MockProvider** for tests | Free tier enforces **10 requests/minute** per model, so one 6-tool turn can consume most of the budget: enforce per-user limits and 429 backoff. No paid fallback provider |
| AI tools | Six read-only MVP tools; no autonomous writes | `compare_configurations`, saved-design tools, and agent-executed `save_design` are P1 |
| Quote flow | Request a quote; no checkout or payment | Estimates are explicitly labelled as estimates |
| Sharing and secondary design actions | P1: revocable share links, rename, duplicate, delete | Not MVP blockers; do not let them delay P0 flows |
| Admin compatibility rules | Seeded declarative rules with minimal admin controls/editor | Full visual rule builder is P1 |
| Notifications | In-app confirmation only | Email/SMS are P1 and not required |
| Analytics/monitoring | Structured logs, free-tier platform logs, first-party events | No paid analytics or monitoring service required |
| Animation direction | Premium, warm, minimal, editorial, inspired by the reference image | Respect reduced motion; avoid fabricated claims or marketplace/AR/cart elements |

---

# 20. Glossary

| Term | Meaning |
|---|---|
| 3D Configurator | Interactive UI for selecting supported product options and seeing the model update |
| GLB | Binary glTF format commonly used to package 3D scenes and assets |
| glTF | Open 3D asset delivery format |
| R3F | React Three Fiber, a React renderer for Three.js |
| Agent | AI-driven component that can choose from a controlled set of tools to complete a bounded task |
| Tool calling | Model output that requests execution of a named application function with structured arguments |
| Human-in-the-loop | A workflow where a person must approve a consequential action |
| RAG | Retrieval-Augmented Generation; grounding a model response in retrieved source information |
| Configuration schema | Definition of allowed options, dimensions, and compatibility rules for a product |
| Design snapshot | Immutable record of a configuration and its associated price snapshot |
| Idempotency | Property that makes repeated identical requests safe from duplicate side effects |
| MVP | Minimum Viable Product; the smallest coherent release that demonstrates the core product value |
| PKR | Pakistani Rupee, ISO 4217 currency code `PKR`; the only currency used in the evaluation MVP |
| Paisa | One hundredth of a Pakistani Rupee; integer storage unit used for money in the database and pricing engine |
| Free-tier evaluation build | The internship MVP delivered for supervisor review using only free-tier services that do not require a credit card; not a production commercial service |
| Groq | AI inference provider used in the MVP through an OpenAI-compatible `ModelProvider` adapter with a server-side free-tier API key |
| MockProvider | Deterministic local/test implementation of `ModelProvider` that makes no external AI calls |
| ImgBB | Free image hosting service used in the MVP to store product images and static 3D fallback images referenced by URL |
| Vercel Hobby / Render Free / Neon Free | Free-tier hosting services used for the Next.js web app, Express API, and PostgreSQL database respectively |

---

# 21. Technical References

The following official or primary technical references informed the recommended implementation direction. Re-check compatibility and release status when dependencies are installed; do not blindly copy version numbers from older examples.

1. **Next.js App Router documentation** — https://nextjs.org/docs/app  
   Reference for the App Router, server/client component boundaries, and application routing.
2. **React Three Fiber documentation** — https://r3f.docs.pmnd.rs/  
   Reference for declarative Three.js scenes in React. The documentation notes that R3F major versions must match the React major version; v9 pairs with React 19.
3. **Three.js GLTFLoader documentation** — https://threejs.org/docs/pages/GLTFLoader.html  
   Reference for loading glTF 2.0 assets and supported extensions.
4. **Motion for React documentation** — https://motion.dev/docs/react-animation  
   Reference for component, gesture, layout, and transition animations.
5. **Motion reduced-motion configuration** — https://motion.dev/docs/react-motion-config  
   Reference for respecting user reduced-motion preferences.
6. **OWASP GenAI Security Project — LLM03:2026 Excessive Agency** — https://genai.owasp.org/llm2026/llm032026-excessive-agency/  
   Reference for limiting agent functionality, permissions, and autonomy and for requiring human approval for consequential actions.
7. **OWASP Top 10 for Large Language Model Applications** — https://owasp.org/projects/top-10-for-large-language-model-applications  
   Reference for prompt injection, insecure output handling, sensitive information disclosure, and other LLM application risks.
8. **Groq API documentation** — https://console.groq.com/docs  
   Reference for Groq chat completions, tool calling, model selection, and free-tier rate limits.
9. **ImgBB** — https://imgbb.com/  
   Free image hosting used for product and fallback image URLs.
10. **Vercel Hobby plan documentation** — https://vercel.com/docs/plans/hobby  
    Reference for free-tier usage limits and function configuration.
11. **Render free deployment documentation** — https://render.com/docs/free  
    Reference for free web service limitations, including idle spin-down, ephemeral filesystem, and database expiry.
12. **Neon pricing and free plan** — https://neon.com/pricing  
    Reference for free PostgreSQL limits, scale-to-zero behavior, and paid-plan differences.
13. **Poly Haven asset license (CC0)** — https://polyhaven.com/license  
    Example of a free-license source for 3D models and textures; verify each downloaded asset and record its source.

---

## Final Product Principle

FurniGrid must demonstrate that visual sophistication and engineering discipline can coexist. The 3D experience should be genuinely interactive, the AI agent should work with real application data and bounded tools, the backend must remain the source of truth, and every important customer action must be understandable and controllable.

For this internship evaluation MVP, the same standards apply within free-tier constraints: use only no-card free services, protect secrets, document every external asset and license, keep the manual experience fully usable without AI or 3D, and deliver a project that a supervisor can run, review, and evaluate end to end.

**Build the experience as a design studio, engineer it as a reliable commerce workflow, and treat the AI agent as a constrained product capability—not as an unrestricted autonomous administrator.**
