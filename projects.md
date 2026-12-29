---
layout: default
place: doors
title: Projects
description: Public work with something concrete behind it.
permalink: /projects/
---
{% assign projects = site.projects | sort: 'order' %}
<main id="main">
  <section class="doors">
    <canvas class="light" aria-hidden="true"></canvas>
    <h1>Projects</h1>
    <i class="run all" data-run="right"></i>
    {% for p in projects limit: 3 %}
    <a class="door" data-door="{{ forloop.index0 }}" data-through href="{{ p.url | relative_url }}">
      <span class="frame"><canvas width="500" height="500" aria-hidden="true"></canvas><i class="perch" data-face="{% if forloop.last %}l{% else %}r{% endif %}"{% unless forloop.last %} data-asked{% endunless %}></i><i class="run each" data-run></i></span>
      <span class="label"><span class="name">{{ p.title }}</span> <span class="what">{{ p.description }}</span></span>
    </a>
    {% endfor %}
  </section>
  {% if projects.size > 3 %}
  <section class="rest">
    <ul>{% for p in projects offset: 3 %}
      <li><a href="{{ p.url | relative_url }}">{{ p.title }}</a> <span>{{ p.description }}</span></li>{% endfor %}
    </ul>
  </section>
  {% endif %}
</main>
{% include foot.html %}
